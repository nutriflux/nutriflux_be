const FoodProduct = require('../models/FoodProduct');
const Recipe = require('../models/Recipe');
const RecipeLike = require('../models/RecipeLike');
const asyncHandler = require('../utils/asyncHandler');
const { productAccessFilter, recipeAccessFilter } = require('../utils/accessFilters');
const { calculateFromPer100, sumNutrition } = require('../utils/nutrition');
const {
  createError,
  ensurePositiveNumber,
  requireFields,
} = require('../utils/validation');

const buildRecipeIngredients = async (ingredients, userId) => {
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    throw createError('At least one ingredient is required', 400);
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
      throw createError('Ingredient product not found or not accessible', 404);
    }

    const nutrition = calculateFromPer100(product, ingredient.quantity);

    preparedIngredients.push({
      product: product._id,
      quantity: ingredient.quantity,
      unitType: ingredient.unitType || product.unitType || 'g',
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

const createRecipe = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'ingredients']);

  const ingredients = await buildRecipeIngredients(req.body.ingredients, req.user._id);
  const totals = getRecipeTotals(ingredients);

  const recipe = await Recipe.create({
    author: req.user._id,
    name: req.body.name,
    description: req.body.description,
    preparation: req.body.preparation,
    servings: req.body.servings || 1,
    visibility: req.body.visibility || 'private',
    ingredients,
    ...totals,
  });

  res.status(201).json({
    message: 'Recipe created successfully',
    recipe,
  });
});

const getRecipes = asyncHandler(async (req, res) => {
  const { search, mine } = req.query;
  const filters = [];

  if (mine === 'true') {
    filters.push({ author: req.user._id });
  } else {
    filters.push(recipeAccessFilter(req.user._id));
  }

  if (search) {
    filters.push({ name: { $regex: search, $options: 'i' } });
  }

  const recipes = await Recipe.find({ $and: filters })
    .populate('author', 'name email')
    .sort({ createdAt: -1 });

  res.json({ recipes });
});

const getRecipeById = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findOne({
    _id: req.params.id,
    ...recipeAccessFilter(req.user._id),
  })
    .populate('author', 'name email')
    .populate('ingredients.product');

  if (!recipe) {
    throw createError('Recipe not found', 404);
  }

  res.json({ recipe });
});

const updateRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findById(req.params.id);

  if (!recipe) {
    throw createError('Recipe not found', 404);
  }

  if (recipe.author.toString() !== req.user._id.toString()) {
    throw createError('Only the recipe author can update this recipe', 403);
  }

  const allowedFields = ['name', 'description', 'preparation', 'servings', 'visibility'];
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      recipe[field] = req.body[field];
    }
  });

  if (req.body.ingredients !== undefined) {
    recipe.ingredients = await buildRecipeIngredients(req.body.ingredients, req.user._id);
    const totals = getRecipeTotals(recipe.ingredients);
    recipe.totalCalories = totals.totalCalories;
    recipe.totalProtein = totals.totalProtein;
    recipe.totalCarbs = totals.totalCarbs;
    recipe.totalFat = totals.totalFat;
  }

  await recipe.save();

  res.json({
    message: 'Recipe updated successfully',
    recipe,
  });
});

const deleteRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findById(req.params.id);

  if (!recipe) {
    throw createError('Recipe not found', 404);
  }

  if (recipe.author.toString() !== req.user._id.toString()) {
    throw createError('Only the recipe author can delete this recipe', 403);
  }

  await RecipeLike.deleteMany({ recipe: recipe._id });
  await recipe.deleteOne();

  res.json({ message: 'Recipe deleted successfully' });
});

const likeRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findOne({
    _id: req.params.id,
    ...recipeAccessFilter(req.user._id),
  });

  if (!recipe) {
    throw createError('Recipe not found', 404);
  }

  const existingLike = await RecipeLike.findOne({
    user: req.user._id,
    recipe: recipe._id,
  });

  if (existingLike) {
    return res.json({ message: 'Recipe already liked' });
  }

  const like = await RecipeLike.create({
    user: req.user._id,
    recipe: recipe._id,
  });

  return res.status(201).json({
    message: 'Recipe liked successfully',
    like,
  });
});

const unlikeRecipe = asyncHandler(async (req, res) => {
  const deletedLike = await RecipeLike.findOneAndDelete({
    user: req.user._id,
    recipe: req.params.id,
  });

  if (!deletedLike) {
    throw createError('Recipe like not found', 404);
  }

  res.json({ message: 'Recipe like removed successfully' });
});

module.exports = {
  createRecipe,
  deleteRecipe,
  getRecipeById,
  getRecipes,
  likeRecipe,
  unlikeRecipe,
  updateRecipe,
};
