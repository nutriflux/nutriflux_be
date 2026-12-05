const { roundNutrition } = require('../utils/nutrition');
const { normalizeSearchText } = require('../utils/productSearch');

class ExternalFoodSearchError extends Error {
  constructor(message, code = 'unavailable') {
    super(message);
    this.name = 'ExternalFoodSearchError';
    this.code = code;
  }
}

class OpenFoodFactsService {
  constructor({
    fetchImpl = global.fetch,
    baseUrl =
      process.env.OPEN_FOOD_FACTS_SEARCH_URL ||
      'https://search.openfoodfacts.org',
    productBaseUrl =
      process.env.OPEN_FOOD_FACTS_PRODUCT_URL ||
      'https://world.openfoodfacts.org',
    userAgent =
      process.env.OPEN_FOOD_FACTS_USER_AGENT ||
      'NutriFlux/1.0 (development)',
    timeoutMs = 8000,
    cacheTtlMs = 15 * 60 * 1000,
    minRequestIntervalMs = 6500,
    now = () => Date.now(),
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.baseUrl = baseUrl;
    this.productBaseUrl = productBaseUrl;
    this.userAgent = userAgent;
    this.timeoutMs = timeoutMs;
    this.cacheTtlMs = cacheTtlMs;
    this.minRequestIntervalMs = minRequestIntervalMs;
    this.now = now;
    this.cache = new Map();
    this.barcodeCache = new Map();
    this.lastRequestAt = 0;
  }

  async search(query, { limit = 8 } = {}) {
    const normalizedQuery = normalizeSearchText(query);
    if (normalizedQuery.length < 2) {
      return [];
    }

    const safeLimit = Math.min(Math.max(limit, 1), 12);
    const cacheKey = `${normalizedQuery}:${safeLimit}`;
    const cached = this.cache.get(cacheKey);
    const now = this.now();

    if (cached && cached.expiresAt > now) {
      return cached.products;
    }

    if (
      this.lastRequestAt > 0 &&
      now - this.lastRequestAt < this.minRequestIntervalMs
    ) {
      throw new ExternalFoodSearchError(
        'Open Food Facts search is locally rate limited',
        'rate_limited'
      );
    }

    this.lastRequestAt = now;
    const url = new URL('/search', this.baseUrl);
    url.searchParams.set('q', escapeLuceneQuery(query.trim()));
    url.searchParams.set('page_size', safeLimit.toString());
    url.searchParams.set('langs', 'bs,sr,hr,en');
    url.searchParams.set('boost_phrase', 'true');
    url.searchParams.set(
      'fields',
      [
        'code',
        'product_name',
        'brands',
        'categories',
        'nutriments',
        'product_quantity_unit',
        'serving_quantity_unit',
        'quantity',
        'serving_size',
        'image_front_small_url',
      ].join(',')
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': this.userAgent,
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new ExternalFoodSearchError(
          `Open Food Facts returned HTTP ${response.status}`,
          response.status === 429 ? 'rate_limited' : 'unavailable'
        );
      }

      const payload = await response.json();
      const hits = Array.isArray(payload.hits) ? payload.hits : [];
      const products = hits.map(mapOpenFoodFactsHit).filter(Boolean);

      this._storeCache(cacheKey, products, now);
      return products;
    } catch (error) {
      if (error instanceof ExternalFoodSearchError) {
        throw error;
      }

      throw new ExternalFoodSearchError(
        error.name === 'AbortError'
          ? 'Open Food Facts request timed out'
          : 'Open Food Facts request failed'
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  async lookupBarcode(barcode) {
    const cached = this.barcodeCache.get(barcode);
    const now = this.now();
    if (cached && cached.expiresAt > now) {
      return cached.product;
    }

    const url = new URL(`/api/v2/product/${barcode}`, this.productBaseUrl);
    url.searchParams.set(
      'fields',
      [
        'code',
        'product_name',
        'brands',
        'categories',
        'nutriments',
        'product_quantity_unit',
        'serving_quantity_unit',
        'quantity',
        'serving_size',
        'image_front_small_url',
      ].join(',')
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': this.userAgent,
        },
        signal: controller.signal,
      });

      if (response.status === 404) {
        this._storeBarcodeCache(barcode, null, now);
        return null;
      }

      if (!response.ok) {
        throw new ExternalFoodSearchError(
          `Open Food Facts returned HTTP ${response.status}`,
          response.status === 429 ? 'rate_limited' : 'unavailable'
        );
      }

      const payload = await response.json();
      const hit =
        payload.status === 1 && payload.product
          ? { code: payload.code || barcode, ...payload.product }
          : null;
      const product = mapOpenFoodFactsHit(hit);

      this._storeBarcodeCache(barcode, product, now);
      return product;
    } catch (error) {
      if (error instanceof ExternalFoodSearchError) {
        throw error;
      }

      throw new ExternalFoodSearchError(
        error.name === 'AbortError'
          ? 'Open Food Facts request timed out'
          : 'Open Food Facts request failed'
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  _storeCache(key, products, now) {
    if (this.cache.size >= 200) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      products,
      expiresAt: now + this.cacheTtlMs,
    });
  }

  _storeBarcodeCache(barcode, product, now) {
    if (this.barcodeCache.size >= 300) {
      const oldestKey = this.barcodeCache.keys().next().value;
      this.barcodeCache.delete(oldestKey);
    }

    this.barcodeCache.set(barcode, {
      product,
      expiresAt: now + this.cacheTtlMs,
    });
  }
}

const mapOpenFoodFactsHit = (hit) => {
  if (!hit || typeof hit !== 'object') {
    return null;
  }

  const externalId = stringValue(hit.code);
  const name = localizedString(hit.product_name);
  const nutriments = hit.nutriments;
  if (!externalId || !name || !nutriments || typeof nutriments !== 'object') {
    return null;
  }

  const caloriesPer100 = nutritionNumber(
    nutriments['energy-kcal_100g'] ?? nutriments['energy-kcal']
  );
  const proteinPer100 = nutritionNumber(nutriments.proteins_100g);
  const carbsPer100 = nutritionNumber(nutriments.carbohydrates_100g);
  const fatPer100 = nutritionNumber(nutriments.fat_100g);

  if (
    caloriesPer100 === null ||
    proteinPer100 === null ||
    carbsPer100 === null ||
    fatPer100 === null
  ) {
    return null;
  }

  // OFF uses the _100g suffix for values per 100 ml on liquid products.
  const unitType =
    quantityBasis(hit.product_quantity_unit) ||
    quantityBasis(hit.quantity) ||
    quantityBasis(hit.serving_quantity_unit) ||
    quantityBasis(hit.serving_size);

  return {
    externalId,
    barcode: externalId,
    name,
    brand: listOrString(hit.brands),
    category: listOrString(hit.categories) || 'Brendirani proizvod',
    imageUrl: stringValue(hit.image_front_small_url),
    caloriesPer100,
    proteinPer100,
    carbsPer100,
    fatPer100,
    unitType: unitType || 'g',
    ...(unitType && { nutritionBasisChecked: true }),
  };
};

const quantityBasis = (value) => {
  const text = stringValue(value);
  if (!text) return undefined;
  const unit = /^(ml|cl|dl|l|g|kg|mg)$/i.exec(text)?.[1] ||
    /\d\s*(ml|cl|dl|l|g|kg|mg)\b/i.exec(text)?.[1];
  if (!unit) return undefined;
  return unit.toLowerCase().endsWith('l') ? 'ml' : 'g';
};

const nutritionNumber = (value) => {
  const number = typeof value === 'number' ? value : Number(stringValue(value));
  return Number.isFinite(number) && number >= 0 ? roundNutrition(number) : null;
};

const stringValue = (value) =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

const localizedString = (value) => {
  if (typeof value === 'string') {
    return stringValue(value);
  }

  if (!value || typeof value !== 'object') {
    return undefined;
  }

  return (
    stringValue(value.bs) ||
    stringValue(value.sr) ||
    stringValue(value.hr) ||
    stringValue(value.en) ||
    Object.values(value).map(stringValue).find(Boolean)
  );
};

const listOrString = (value) => {
  if (Array.isArray(value)) {
    return value.map(stringValue).filter(Boolean).join(', ') || undefined;
  }

  return stringValue(value);
};

const escapeLuceneQuery = (value) =>
  value.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');

module.exports = {
  ExternalFoodSearchError,
  OpenFoodFactsService,
  escapeLuceneQuery,
  mapOpenFoodFactsHit,
};
