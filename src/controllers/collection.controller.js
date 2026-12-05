const Recipe = require('../models/Recipe');
const RecipeCollection = require('../models/RecipeCollection');
const asyncHandler = require('../utils/asyncHandler');
const {
  getRecipeEngagementMap,
} = require('../services/recipeEngagement.service');
const { recipeAccessFilter } = require('../utils/accessFilters');
const { serializeCollection } = require('../utils/recipeSerializer');
const { createError, ensureString, requireFields } = require('../utils/validation');

const getOwnedCollection = async (collectionId, userId) => {
  const collection = await RecipeCollection.findOne({
    _id: collectionId,
    user: userId,
  });

  if (!collection) {
    throw createError('Kolekcija nije pronađena.', 404);
  }

  return collection;
};

const validateCollectionData = (body, { partial = false } = {}) => {
  if (!partial) {
    requireFields(body, ['name']);
  }
  const data = {};
  if (body.name !== undefined) {
    data.name = ensureString(body.name, 'name', {
      minLength: 2,
      maxLength: 60,
    });
  }
  if (body.description !== undefined) {
    data.description = body.description
      ? ensureString(body.description, 'description', { maxLength: 240 })
      : '';
  }
  return data;
};

const accessibleRecipes = async (collection, userId) => {
  if (!collection.recipes?.length) {
    return [];
  }
  const recipes = await Recipe.find({
    _id: { $in: collection.recipes },
    ...(await recipeAccessFilter(userId)),
  }).populate('author', 'name avatarUrl avatarThumbnailUrl');
  const order = new Map(collection.recipes.map((id, index) => [id.toString(), index]));
  return recipes.sort(
    (first, second) => order.get(first.id) - order.get(second.id)
  );
};

const serializeCollectionWithEngagement = async (
  collection,
  viewerId,
  recipes = []
) => {
  const engagementByRecipe = await getRecipeEngagementMap(recipes, viewerId);
  return serializeCollection(collection, viewerId, {
    recipes,
    engagementByRecipe,
  });
};

const createCollection = asyncHandler(async (req, res) => {
  const data = validateCollectionData(req.body);
  const collection = await RecipeCollection.create({
    user: req.user._id,
    ...data,
    recipes: [],
  });

  res.status(201).json({
    message: 'Kolekcija je kreirana.',
    collection: serializeCollection(collection, req.user._id),
  });
});

const getCollections = asyncHandler(async (req, res) => {
  const collections = await RecipeCollection.find({ user: req.user._id }).sort({
    createdAt: -1,
  });
  const serialized = await Promise.all(
    collections.map(async (collection) => {
      const recipes = await accessibleRecipes(collection, req.user._id);
      return serializeCollectionWithEngagement(
        collection,
        req.user._id,
        recipes
      );
    })
  );

  res.json({ collections: serialized });
});

const getCollectionById = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  const recipes = await accessibleRecipes(collection, req.user._id);
  res.json({
    collection: await serializeCollectionWithEngagement(
      collection,
      req.user._id,
      recipes
    ),
  });
});

const updateCollection = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  Object.assign(collection, validateCollectionData(req.body, { partial: true }));
  await collection.save();
  const recipes = await accessibleRecipes(collection, req.user._id);
  res.json({
    message: 'Kolekcija je ažurirana.',
    collection: await serializeCollectionWithEngagement(
      collection,
      req.user._id,
      recipes
    ),
  });
});

const addRecipeToCollection = asyncHandler(async (req, res) => {
  const ownedCollection = await getOwnedCollection(req.params.id, req.user._id);
  const recipe = await Recipe.findOne({
    _id: req.params.recipeId,
    ...(await recipeAccessFilter(req.user._id)),
  });

  if (!recipe) {
    throw createError('Jelo nije pronađeno.', 404);
  }

  const collection = await RecipeCollection.findOneAndUpdate(
    {
      _id: ownedCollection._id,
      user: req.user._id,
      recipes: { $ne: recipe._id },
    },
    { $addToSet: { recipes: recipe._id } },
    { new: true }
  );
  if (!collection) {
    await getOwnedCollection(req.params.id, req.user._id);
    throw createError('Jelo je već u ovoj kolekciji.', 409);
  }
  const recipes = await accessibleRecipes(collection, req.user._id);

  res.json({
    message: 'Jelo je dodano u kolekciju.',
    collection: await serializeCollectionWithEngagement(
      collection,
      req.user._id,
      recipes
    ),
  });
});

const removeRecipeFromCollection = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  collection.recipes.pull(req.params.recipeId);
  await collection.save();
  const recipes = await accessibleRecipes(collection, req.user._id);

  res.json({
    message: 'Jelo je uklonjeno iz kolekcije.',
    collection: await serializeCollectionWithEngagement(
      collection,
      req.user._id,
      recipes
    ),
  });
});

const deleteCollection = asyncHandler(async (req, res) => {
  const collection = await getOwnedCollection(req.params.id, req.user._id);
  await collection.deleteOne();

  res.json({ message: 'Kolekcija je obrisana.' });
});

module.exports = {
  addRecipeToCollection,
  createCollection,
  deleteCollection,
  getCollectionById,
  getCollections,
  removeRecipeFromCollection,
  updateCollection,
};
