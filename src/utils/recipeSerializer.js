const { roundNutrition } = require('./nutrition');

const idOf = (value) => value?._id?.toString?.() || value?.toString?.() || '';

const serializeAuthor = (author) => ({
  id: idOf(author),
  name: author?.name || '',
  avatarUrl: author?.avatarUrl || null,
  avatarThumbnailUrl: author?.avatarThumbnailUrl || author?.avatarUrl || null,
});

const nutritionValues = (recipe) => ({
  calories: recipe.totalCalories || 0,
  protein: recipe.totalProtein || 0,
  carbs: recipe.totalCarbs || 0,
  fat: recipe.totalFat || 0,
});

const serializeRecipe = (
  recipe,
  viewerId,
  { detailed = false, engagement = {} } = {}
) => {
  const totals = nutritionValues(recipe);
  const servings = recipe.servings || 1;
  const serialized = {
    id: idOf(recipe),
    name: recipe.name,
    description: recipe.description || '',
    preparation: recipe.preparation || '',
    servings,
    visibility: recipe.visibility === 'followers' ? 'following' : recipe.visibility,
    imageUrl: recipe.imageUrl || null,
    imageThumbnailUrl: recipe.imageThumbnailUrl || recipe.imageUrl || null,
    totals,
    perServing: {
      calories: roundNutrition(totals.calories / servings),
      protein: roundNutrition(totals.protein / servings),
      carbs: roundNutrition(totals.carbs / servings),
      fat: roundNutrition(totals.fat / servings),
    },
    ingredientCount: recipe.ingredients?.length || 0,
    author: serializeAuthor(recipe.author),
    isMine: idOf(recipe.author) === viewerId.toString(),
    likeCount: engagement.likeCount || 0,
    likedByMe: Boolean(engagement.likedByMe),
    canLike: Boolean(engagement.canLike),
    createdAt: recipe.createdAt,
    updatedAt: recipe.updatedAt,
  };

  if (detailed) {
    serialized.ingredients = (recipe.ingredients || []).map((ingredient) => ({
      productId: idOf(ingredient.product),
      name: ingredient.nameSnapshot || ingredient.product?.name || 'Sastojak',
      brand: ingredient.brandSnapshot || ingredient.product?.brand || null,
      category:
        ingredient.categorySnapshot || ingredient.product?.category || 'Hrana',
      quantity: ingredient.quantity,
      unitType: ingredient.unitType,
      calories: ingredient.calories || 0,
      protein: ingredient.protein || 0,
      carbs: ingredient.carbs || 0,
      fat: ingredient.fat || 0,
    }));
  }

  return serialized;
};

const serializeCollection = (
  collection,
  viewerId,
  { recipes = [], engagementByRecipe = new Map() } = {}
) => ({
  id: idOf(collection),
  name: collection.name,
  description: collection.description || '',
  recipeCount: recipes.length,
  coverImageUrls: recipes
    .map((recipe) => recipe.imageThumbnailUrl || recipe.imageUrl)
    .filter(Boolean)
    .slice(0, 4),
  recipes: recipes.map((recipe) =>
    serializeRecipe(recipe, viewerId, {
      engagement: engagementByRecipe.get(idOf(recipe)),
    })
  ),
  createdAt: collection.createdAt,
  updatedAt: collection.updatedAt,
});

module.exports = { serializeCollection, serializeRecipe };
