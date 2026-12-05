const FoodProduct = require('../models/FoodProduct');
const {
  ExternalFoodSearchError,
  OpenFoodFactsService,
} = require('../services/openFoodFacts.service');
const {
  TranslationService,
  TranslationServiceError,
} = require('../services/translation.service');
const {
  UsdaFoodDataError,
  UsdaFoodDataService,
} = require('../services/usdaFoodData.service');
const asyncHandler = require('../utils/asyncHandler');
const { productAccessFilter } = require('../utils/accessFilters');
const {
  buildSearchTerms,
  escapeRegex,
  normalizeSearchText,
} = require('../utils/productSearch');
const {
  createError,
  ensureNonNegativeNumber,
  ensureOneOf,
  ensureString,
  requireFields,
} = require('../utils/validation');

const openFoodFactsService = new OpenFoodFactsService();
const translationService = new TranslationService();
const usdaFoodDataService = new UsdaFoodDataService();

const getProducts = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const filters = [productAccessFilter(req.user._id)];

  if (search) {
    filters.push({ name: { $regex: search, $options: 'i' } });
  }

  const products = await FoodProduct.find({ $and: filters })
    .sort({ popularityScore: -1, name: 1 })
    .limit(100);

  res.json({ products });
});

const getPopularProducts = asyncHandler(async (req, res) => {
  const requestedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 30)
    : 12;
  const products = await FoodProduct.find(productAccessFilter(req.user._id))
    .sort({ popularityScore: -1, name: 1 })
    .limit(limit);

  res.json({ products: products.map(serializeProduct) });
});

const searchProducts = asyncHandler(async (req, res) => {
  const query = ensureString(req.query.q, 'q', {
    minLength: 2,
    maxLength: 80,
  });
  const normalizedQuery = normalizeSearchText(query);
  const originalPattern = new RegExp(escapeRegex(query), 'i');
  const normalizedPattern = new RegExp(escapeRegex(normalizedQuery), 'i');
  const matchesQuery = {
    $or: [
      { name: originalPattern },
      { aliases: originalPattern },
      { brand: originalPattern },
      { searchTerms: normalizedPattern },
    ],
  };
  const [ownedProducts, catalogProducts] = await Promise.all([
    FoodProduct.find({ ...matchesQuery, createdBy: req.user._id, source: 'manual' })
      .sort({ name: 1, _id: 1 })
      .limit(8),
    FoodProduct.find({
      $and: [
        productAccessFilter(req.user._id),
        matchesQuery,
        { $nor: [{ createdBy: req.user._id, source: 'manual' }] },
      ],
    })
      .sort({ popularityScore: -1, name: 1 })
      .limit(8),
  ]);

  const externalSearchEnabled = req.query.external !== 'false';
  let openFoodFactsProducts = [];
  let usdaProducts = [];
  let translatedQuery = null;
  let openFoodFactsStatus = externalSearchEnabled ? 'ok' : 'skipped';
  let translationStatus = externalSearchEnabled ? 'ok' : 'skipped';
  let usdaStatus = externalSearchEnabled ? 'ok' : 'skipped';

  if (externalSearchEnabled) {
    await Promise.all([
      (async () => {
        try {
          const results = await openFoodFactsService.search(query, { limit: 6 });
          openFoodFactsProducts = await cacheExternalProducts(
            results,
            'open_food_facts'
          );
        } catch (error) {
          openFoodFactsStatus =
            error instanceof ExternalFoodSearchError
              ? error.code
              : 'unavailable';
        }
      })(),
      (async () => {
        try {
          translatedQuery = await translationService.toEnglish(query);
        } catch (error) {
          translationStatus =
            error instanceof TranslationServiceError
              ? error.code
              : 'unavailable';
          usdaStatus = 'skipped';
          return;
        }

        try {
          const results = await usdaFoodDataService.search(translatedQuery, {
            limit: 6,
          });
          usdaProducts = await cacheExternalProducts(results, 'usda');
        } catch (error) {
          usdaStatus =
            error instanceof UsdaFoodDataError ? error.code : 'unavailable';
        }
      })(),
    ]);
  }

  const refreshedProducts = new Map(
    openFoodFactsProducts.map((product) => [product.id, product])
  );
  const merged = [
    ...ownedProducts,
    ...mergeProducts(
      catalogProducts.map((product) => refreshedProducts.get(product.id) || product),
      openFoodFactsProducts,
      usdaProducts
    ),
  ].slice(0, 20);

  res.json({
    products: merged.map(serializeProduct),
    meta: {
      query,
      translatedQuery,
      localCount: ownedProducts.length + catalogProducts.length,
      externalCount: openFoodFactsProducts.length + usdaProducts.length,
      openFoodFactsCount: openFoodFactsProducts.length,
      usdaCount: usdaProducts.length,
      // Kept for compatibility with older Flutter builds.
      externalStatus: openFoodFactsStatus,
      openFoodFactsStatus,
      translationStatus,
      usdaStatus,
    },
  });
});

const getProductByBarcode = asyncHandler(async (req, res) => {
  const barcode = ensureString(req.params.barcode, 'barcode', {
    minLength: 8,
    maxLength: 14,
  });
  if (!/^\d{8,14}$/.test(barcode)) {
    throw createError('Barcode must contain between 8 and 14 digits', 400);
  }

  const localProduct = await FoodProduct.findOne({
    barcode,
    ...productAccessFilter(req.user._id),
  });
  const isLegacyOpenFoodFactsProduct =
    localProduct?.externalSource === 'open_food_facts' &&
    !localProduct.nutritionBasisChecked;
  const localResponse = () => res.json({
    product: serializeProduct(localProduct),
    meta: { barcode, provider: 'nutriflux' },
  });
  if (localProduct && !isLegacyOpenFoodFactsProduct) {
    return localResponse();
  }

  let externalProduct;
  try {
    externalProduct = await openFoodFactsService.lookupBarcode(barcode);
  } catch (error) {
    if (error instanceof ExternalFoodSearchError) {
      if (localProduct) return localResponse();
      throw createError(
        error.code === 'rate_limited'
          ? 'Servis za barkod je trenutno zauzet. Pokušaj ponovo uskoro.'
          : 'Trenutno ne možemo provjeriti ovaj barkod.',
        error.code === 'rate_limited' ? 429 : 503
      );
    }
    throw error;
  }

  if (!externalProduct) {
    if (localProduct) return localResponse();
    throw createError('Proizvod s ovim barkodom nije pronađen.', 404);
  }

  const [cachedProduct] = await cacheExternalProducts([
    { ...externalProduct, nutritionBasisChecked: true },
  ]);
  return res.json({
    product: serializeProduct(cachedProduct),
    meta: { barcode, provider: 'open_food_facts' },
  });
});

const createProduct = asyncHandler(async (req, res) => {
  requireFields(req.body, [
    'name',
    'caloriesPer100',
    'proteinPer100',
    'carbsPer100',
    'fatPer100',
  ]);

  const {
    name,
    barcode,
    caloriesPer100,
    proteinPer100,
    carbsPer100,
    fatPer100,
    unitType,
    category,
    brand,
    aliases,
  } = req.body;

  ensureNonNegativeNumber(caloriesPer100, 'caloriesPer100');
  ensureNonNegativeNumber(proteinPer100, 'proteinPer100');
  ensureNonNegativeNumber(carbsPer100, 'carbsPer100');
  ensureNonNegativeNumber(fatPer100, 'fatPer100');
  const normalizedName = ensureString(name, 'name', { minLength: 2, maxLength: 120 });
  const normalizedUnit = ensureOneOf(unitType ?? 'g', 'unitType', ['g', 'ml', 'piece']);

  const normalizedAliases = Array.isArray(aliases)
    ? aliases
        .filter((alias) => typeof alias === 'string')
        .map((alias) => alias.trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];
  const product = await FoodProduct.create({
    name: normalizedName,
    barcode,
    category,
    brand,
    aliases: normalizedAliases,
    searchTerms: buildSearchTerms({
      name: normalizedName,
      aliases: normalizedAliases,
      brand,
      category,
    }),
    caloriesPer100,
    proteinPer100,
    carbsPer100,
    fatPer100,
    unitType: normalizedUnit,
    source: 'manual',
    createdBy: req.user._id,
    isPublic: false,
  });

  res.status(201).json({
    message: 'Product created successfully',
    product: serializeProduct(product),
  });
});

const cacheExternalProducts = async (
  products,
  externalSource = 'open_food_facts'
) =>
  Promise.all(
    products.map(async (product) => {
      if (product.barcode) {
        const existingByBarcode = await FoodProduct.findOne({
          barcode: product.barcode,
          isPublic: true,
          source: { $ne: 'manual' },
        });
        if (existingByBarcode && existingByBarcode.externalSource !== externalSource) {
          return existingByBarcode;
        }
      }

      const { unitType, ...values } = product;
      const unitUpdate = externalSource !== 'open_food_facts' || product.nutritionBasisChecked;
      return FoodProduct.findOneAndUpdate(
        {
          externalSource,
          externalId: product.externalId,
        },
        {
          $set: {
            ...values,
            ...(unitUpdate && { unitType }),
            aliases: [],
            searchTerms: buildSearchTerms(product),
            source: 'external',
            externalSource,
            isPublic: true,
          },
          $setOnInsert: { popularityScore: 0 },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    })
  );

const mergeProducts = (...productGroups) => {
  const merged = [];
  const identifiers = new Set();

  productGroups.flat().forEach((product) => {
    const identifier = product.barcode ||
      `${normalizeSearchText(product.name)}:${normalizeSearchText(product.brand)}:${product.unitType}`;
    if (!identifiers.has(identifier)) {
      identifiers.add(identifier);
      merged.push(product);
    }
  });

  return merged;
};

const serializeProduct = (product) => ({
  id: product._id.toString(),
  name: product.name,
  brand: product.brand || null,
  category: product.category || 'Hrana',
  barcode: product.barcode || null,
  imageUrl: product.imageUrl || null,
  caloriesPer100: product.caloriesPer100,
  proteinPer100: product.proteinPer100,
  carbsPer100: product.carbsPer100,
  fatPer100: product.fatPer100,
  unitType: product.unitType,
  source: product.source,
  provider: product.externalSource || null,
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await FoodProduct.findOne({
    _id: req.params.id,
    ...productAccessFilter(req.user._id),
  });

  if (!product) {
    throw createError('Product not found', 404);
  }

  res.json({ product: serializeProduct(product) });
});

module.exports = {
  createProduct,
  getProductByBarcode,
  getProductById,
  getProducts,
  getPopularProducts,
  searchProducts,
};
