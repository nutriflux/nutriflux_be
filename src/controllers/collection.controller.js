const Recipe = require('../models/Recipe');
const RecipeCollection = require('../models/RecipeCollection');
const asyncHandler = require('../utils/asyncHandler');
const { recipeAccessFilter } = require('../utils/accessFilters');
const { createError, requireFields } = require('../utils/validation');

const getOwnedCollection = async (collectionId, userId) => {
  const collection = await RecipeCollection.findOne({
    _id: collectionId,
    user: userId,
  });

  if (!collection) {
    throw createError('Collection not found', 404);
  }

  return collection;
};

const createCollection = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name']);

  const collection = await RecipeCollection.create({
    user: req.user._id,
    name: req.body.name,
    description: req.body.description,
    recipes: [],
  });

  res.status(201).json({
    message: 'Collection created successfully',
    collection,
  });
});

const getCollections = asyncHandler(async (req, res) => {
  const collections = await RecipeCollection.find({ user: req.user._id }).sort({
    createdAt: -1,
  });

  res.json({ collections });
});

const getCollectionById = asyncHandler(async (req, res) => {
  const collection = await RecipeCollection.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).populate({
    path: 'recipes',
    populate: { path: 'author', select: 'name email' },
  });

  if (!collection) {
    throw createError('Collection not found', 404);
  }

  res.json({ collection });
});

const addRecipeToCollection = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  const recipe = await Recipe.findOne({
    _id: req.params.recipeId,
    ...recipeAccessFilter(req.user._id),
  });

  if (!recipe) {
    throw createError('Recipe not found', 404);
  }

  collection.recipes.addToSet(recipe._id);
  await collection.save();

  res.json({
    message: 'Recipe added to collection successfully',
    collection,
  });
});

const removeRecipeFromCollection = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  collection.recipes.pull(req.params.recipeId);
  await collection.save();

  res.json({
    message: 'Recipe removed from collection successfully',
    collection,
  });
});

const deleteCollection = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  await collection.deleteOne();

  res.json({ message: 'Collection deleted successfully' });
});

module.exports = {
  addRecipeToCollection,
  createCollection,
  deleteCollection,
  getCollectionById,
  getCollections,
  removeRecipeFromCollection,
};
