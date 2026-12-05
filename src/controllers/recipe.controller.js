const FoodProduct = require('../models/FoodProduct');
const Follow = require('../models/Follow');
const Recipe = require('../models/Recipe');
const RecipeCollection = require('../models/RecipeCollection');
const RecipeLike = require('../models/RecipeLike');
const { ImageKitService } = require('../services/imageKit.service');
const {
  canViewerLikeRecipe,
  getRecipeEngagement,
  getRecipeEngagementMap,
} = require('../services/recipeEngagement.service');
const asyncHandler = require('../utils/asyncHandler');
const { productAccessFilter, recipeAccessFilter } = require('../utils/accessFilters');
const { calculateFromPer100, sumNutrition } = require('../utils/nutrition');
const {
  cursorFilter,
  pageFromDocuments,
  parseLimit,
} = require('../utils/pagination');
const { serializeRecipe } = require('../utils/recipeSerializer');
const {
  createError,
  ensureNumberBetween,
  ensureOneOf,
  ensurePositiveNumber,
  ensureString,
  requireFields,
} = require('../utils/validation');

const imageKitService = new ImageKitService();
const VISIBILITIES = ['private', 'public', 'following'];

const requestData = (req) => {
  if (req.body.payload === undefined) {
    return req.body;
  }

  try {
    const parsed = JSON.parse(req.body.payload);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid payload');
    }
    return parsed;
  } catch (_) {
    throw createError('Podaci recepta nisu ispravan JSON.', 400);
  }
};

const validateRecipeData = (data, { partial = false } = {}) => {
  if (!partial) {
    requireFields(data, ['name', 'ingredients']);
  }

  const normalized = {};
  if (data.name !== undefined) {
    normalized.name = ensureString(data.name, 'name', {
      minLength: 2,
      maxLength: 100,
    });
  }
  if (data.description !== undefined) {
    normalized.description = data.description
      ? ensureString(data.description, 'description', { maxLength: 600 })
      : '';
  }
  if (data.preparation !== undefined) {
    normalized.preparation = data.preparation
      ? ensureString(data.preparation, 'preparation', { maxLength: 5000 })
      : '';
  }
  if (data.servings !== undefined) {
    normalized.servings = ensureNumberBetween(
      data.servings,
      'servings',
      1,
      100
    );
  }
  if (data.visibility !== undefined) {
    normalized.visibility = ensureOneOf(
      data.visibility,
      'visibility',
      VISIBILITIES
    );
  }

  return normalized;
};

const buildRecipeIngredients = async (ingredients, userId) => {
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    throw createError('Dodaj najmanje jedan sastojak.', 400);
  }
  if (ingredients.length > 100) {
    throw createError('Recept može imati najviše 100 sastojaka.', 400);
  }

  const preparedIngredients = [];

  for (const ingredient of ingredients) {
    requireFields(ingredient, ['product', 'quantity']);
    ensurePositiveNumber(ingredient.quantity, 'quantity');

    const product = await FoodProduct.findOne({
      _id: ingredient.product,
      ...productAccessFilter(userId),
    });

    if (!product) {
      throw createError('Sastojak nije pronađen ili nije dostupan.', 404);
    }

    const unitType = product.unitType || 'g';
    if (ingredient.unitType !== undefined && ingredient.unitType !== unitType) {
      throw createError('Jedinica sastojka se promijenila. Ponovo odaberi proizvod.', 400);
    }
    const nutrition = calculateFromPer100(product, ingredient.quantity);

    preparedIngredients.push({
      product: product._id,
      nameSnapshot: product.name,
      brandSnapshot: product.brand,
      categorySnapshot: product.category,
      quantity: ingredient.quantity,
      unitType,
      calories: nutrition.calories,
      protein: nutrition.protein,
      carbs: nutrition.carbs,
      fat: nutrition.fat,
    });
  }

  return preparedIngredients;
};

const getRecipeTotals = (ingredients) => {
  const totals = sumNutrition(ingredients);

  return {
    totalCalories: totals.calories,
    totalProtein: totals.protein,
    totalCarbs: totals.carbs,
    totalFat: totals.fat,
  };
};

const populateRecipe = (recipe) =>
  recipe.populate([
    { path: 'author', select: 'name avatarUrl avatarThumbnailUrl' },
    { path: 'ingredients.product' },
  ]);

const createRecipe = asyncHandler(async (req, res) => {
  const data = requestData(req);
  const normalized = validateRecipeData(data);
  const ingredients = await buildRecipeIngredients(data.ingredients, req.user._id);
  const totals = getRecipeTotals(ingredients);
  let uploadedImage;

  if (req.file) {
    uploadedImage = await imageKitService.uploadRecipeImage(req.file, req.user._id);
  }

  try {
    const recipe = await Recipe.create({
      author: req.user._id,
      ...normalized,
      servings: normalized.servings || 1,
      visibility: normalized.visibility || 'private',
      ingredients,
      imageUrl: uploadedImage?.url,
      imageThumbnailUrl: uploadedImage?.thumbnailUrl,
      imageFileId: uploadedImage?.fileId,
      ...totals,
    });
    await populateRecipe(recipe);
    const engagement = await getRecipeEngagement(recipe, req.user._id);

    return res.status(201).json({
      message: 'Jelo je uspješno kreirano.',
      recipe: serializeRecipe(recipe, req.user._id, {
        detailed: true,
        engagement,
      }),
    });
  } catch (error) {
    if (uploadedImage?.fileId) {
      await imageKitService.deleteFile(uploadedImage.fileId).catch(() => {});
    }
    throw error;
  }
});

const getRecipes = asyncHandler(async (req, res) => {
  const { search, mine } = req.query;
  const filters = [];

  if (mine === 'true') {
    filters.push({ author: req.user._id });
  } else {
    filters.push(await recipeAccessFilter(req.user._id));
  }

  if (search) {
    const normalizedSearch = ensureString(search, 'search', {
      minLength: 2,
      maxLength: 80,
    });
    filters.push({ name: { $regex: normalizedSearch, $options: 'i' } });
  }

  const recipes = await Recipe.find({ $and: filters })
    .populate('author', 'name avatarUrl avatarThumbnailUrl')
    .sort({ createdAt: -1 });
  const engagementByRecipe = await getRecipeEngagementMap(
    recipes,
    req.user._id
  );

  res.json({
    recipes: recipes.map((recipe) =>
      serializeRecipe(recipe, req.user._id, {
        engagement: engagementByRecipe.get(recipe.id),
      })
    ),
  });
});

const getExploreRecipes = asyncHandler(async (req, res) => {
  const feed = ensureOneOf(req.query.feed || 'public', 'feed', [
    'public',
    'following',
  ]);
  const limit = parseLimit(req.query.limit);
  const filters = [cursorFilter(req.query.cursor)];

  if (feed === 'public') {
    filters.push({ visibility: 'public', author: { $ne: req.user._id } });
  } else {
    const followedAuthorIds = await Follow.find({
      follower: req.user._id,
    }).distinct('following');
    filters.push(
      { author: { $in: followedAuthorIds } },
      await recipeAccessFilter(req.user._id)
    );
  }

  if (req.query.search) {
    const search = ensureString(req.query.search, 'search', {
      minLength: 2,
      maxLength: 80,
    });
    filters.push({ name: { $regex: search, $options: 'i' } });
  }

  const documents = await Recipe.find({ $and: filters })
    .populate('author', 'name avatarUrl avatarThumbnailUrl')
    .sort({ _id: -1 })
    .limit(limit + 1);
  const page = pageFromDocuments(documents, limit);
  const engagementByRecipe = await getRecipeEngagementMap(
    page.items,
    req.user._id
  );

  res.json({
    feed,
    recipes: page.items.map((recipe) =>
      serializeRecipe(recipe, req.user._id, {
        engagement: engagementByRecipe.get(recipe.id),
      })
    ),
    pagination: page.pagination,
  });
});

const getRecipeById = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findOne({
    _id: req.params.id,
    ...(await recipeAccessFilter(req.user._id)),
  })
    .populate('author', 'name avatarUrl avatarThumbnailUrl')
    .populate('ingredients.product');

  if (!recipe) {
    throw createError('Jelo nije pronađeno.', 404);
  }
  const engagement = await getRecipeEngagement(recipe, req.user._id);

  res.json({
    recipe: serializeRecipe(recipe, req.user._id, {
      detailed: true,
      engagement,
    }),
  });
});

const updateRecipe = asyncHandler(async (req, res) => {
  const data = requestData(req);
  const normalized = validateRecipeData(data, { partial: true });
  const recipe = await Recipe.findById(req.params.id).select('+imageFileId');

  if (!recipe) {
    throw createError('Jelo nije pronađeno.', 404);
  }

  if (recipe.author.toString() !== req.user._id.toString()) {
    throw createError('Samo autor može uređivati ovo jelo.', 403);
  }

  const currentVisibility =
    recipe.visibility === 'followers' ? 'following' : recipe.visibility;
  if (normalized.visibility !== undefined &&
      normalized.visibility !== currentVisibility) {
    throw createError(
      'Kada jednom postavite vidljivost jela, ne možete je više mijenjati.',
      400
    );
  }
  delete normalized.visibility;
  Object.assign(recipe, normalized);

  if (data.ingredients !== undefined) {
    recipe.ingredients = await buildRecipeIngredients(data.ingredients, req.user._id);
    Object.assign(recipe, getRecipeTotals(recipe.ingredients));
  }

  const oldFileId = recipe.imageFileId;
  let uploadedImage;
  if (req.file) {
    uploadedImage = await imageKitService.uploadRecipeImage(req.file, req.user._id);
    recipe.imageUrl = uploadedImage.url;
    recipe.imageThumbnailUrl = uploadedImage.thumbnailUrl;
    recipe.imageFileId = uploadedImage.fileId;
  }

  try {
    await recipe.save();
    await populateRecipe(recipe);
  } catch (error) {
    if (uploadedImage?.fileId) {
      await imageKitService.deleteFile(uploadedImage.fileId).catch(() => {});
    }
    throw error;
  }

  if (uploadedImage && oldFileId) {
    await imageKitService.deleteFile(oldFileId).catch(() => {});
  }
  const engagement = await getRecipeEngagement(recipe, req.user._id);

  res.json({
    message: 'Jelo je uspješno ažurirano.',
    recipe: serializeRecipe(recipe, req.user._id, {
      detailed: true,
      engagement,
    }),
  });
});

const deleteRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findById(req.params.id).select('+imageFileId');

  if (!recipe) {
    throw createError('Jelo nije pronađeno.', 404);
  }

  if (recipe.author.toString() !== req.user._id.toString()) {
    throw createError('Samo autor može obrisati ovo jelo.', 403);
  }

  await Promise.all([
    RecipeLike.deleteMany({ recipe: recipe._id }),
    RecipeCollection.updateMany(
      { recipes: recipe._id },
      { $pull: { recipes: recipe._id } }
    ),
  ]);
  await recipe.deleteOne();

  if (recipe.imageFileId) {
    await imageKitService.deleteFile(recipe.imageFileId).catch(() => {});
  }

  res.json({ message: 'Jelo je obrisano.' });
});

const likeRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findOne({
    _id: req.params.id,
    ...(await recipeAccessFilter(req.user._id)),
  });

  if (!recipe) {
    throw createError('Jelo nije pronađeno.', 404);
  }

  if (!(await canViewerLikeRecipe(recipe, req.user._id))) {
    const message =
      recipe.visibility === 'private'
        ? 'Privatno jelo nije moguće lajkovati.'
        : 'Samo prijatelji autora mogu lajkovati ovo jelo.';
    throw createError(message, 403);
  }

  const result = await RecipeLike.updateOne(
    { user: req.user._id, recipe: recipe._id },
    { $setOnInsert: { user: req.user._id, recipe: recipe._id } },
    { upsert: true }
  );
  const engagement = await getRecipeEngagement(recipe, req.user._id);

  return res.status(result.upsertedCount ? 201 : 200).json({
    message: result.upsertedCount
      ? 'Jelo ti se sviđa.'
      : 'Jelo je već označeno sa sviđa mi se.',
    engagement,
  });
});

const unlikeRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findById(req.params.id);
  if (!recipe) {
    throw createError('Jelo nije pronađeno.', 404);
  }

  await RecipeLike.findOneAndDelete({
    user: req.user._id,
    recipe: recipe._id,
  });
  const engagement = await getRecipeEngagement(recipe, req.user._id);

  res.json({
    message: 'Oznaka sviđanja je uklonjena.',
    engagement,
  });
});

module.exports = {
  buildRecipeIngredients,
  createRecipe,
  deleteRecipe,
  getRecipeById,
  getRecipes,
  getExploreRecipes,
  likeRecipe,
  unlikeRecipe,
  updateRecipe,
};
