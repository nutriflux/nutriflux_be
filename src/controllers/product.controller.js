const FoodProduct = require('../models/FoodProduct');
const asyncHandler = require('../utils/asyncHandler');
const { productAccessFilter } = require('../utils/accessFilters');
const {
  createError,
  ensureNonNegativeNumber,
  requireFields,
} = require('../utils/validation');

const getProducts = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const filters = [productAccessFilter(req.user._id)];

  if (search) {
    filters.push({ name: { $regex: search, $options: 'i' } });
  }

  // TODO: extend this endpoint with OpenFoodFacts/USDA product search.
  const products = await FoodProduct.find({ $and: filters })
    .sort({ name: 1 })
    .limit(100);

  res.json({ products });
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
  } = req.body;

  ensureNonNegativeNumber(caloriesPer100, 'caloriesPer100');
  ensureNonNegativeNumber(proteinPer100, 'proteinPer100');
  ensureNonNegativeNumber(carbsPer100, 'carbsPer100');
  ensureNonNegativeNumber(fatPer100, 'fatPer100');

  const product = await FoodProduct.create({
    name,
    barcode,
    caloriesPer100,
    proteinPer100,
    carbsPer100,
    fatPer100,
    unitType,
    source: 'manual',
    createdBy: req.user._id,
    isPublic: false,
  });

  res.status(201).json({
    message: 'Product created successfully',
    product,
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await FoodProduct.findOne({
    _id: req.params.id,
    ...productAccessFilter(req.user._id),
  });

  if (!product) {
    throw createError('Product not found', 404);
  }

  res.json({ product });
});

module.exports = {
  createProduct,
  getProductById,
  getProducts,
};
