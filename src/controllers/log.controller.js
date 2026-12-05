const DailyLog = require('../models/DailyLog');
const FoodProduct = require('../models/FoodProduct');
const NutritionGoal = require('../models/NutritionGoal');
const Recipe = require('../models/Recipe');
const asyncHandler = require('../utils/asyncHandler');
const { productAccessFilter, recipeAccessFilter } = require('../utils/accessFilters');
const { normalizeDate } = require('../utils/date');
const { buildSnapshotLogItem } = require('../utils/logItem');
const { calculateFromPer100, roundNutrition, sumNutrition } = require('../utils/nutrition');
const {
  createError,
  ensureNumberBetween,
  ensurePositiveNumber,
  requireFields,
} = require('../utils/validation');

const emptyLog = (userId, date) => ({
  user: userId,
  date,
  meals: [],
  totalCalories: 0,
  totalProtein: 0,
  totalCarbs: 0,
  totalFat: 0,
});

const recalculateDailyLog = (log) => {
  const items = log.meals.flatMap((meal) => meal.items || []);
  const totals = sumNutrition(items);

  log.totalCalories = totals.calories;
  log.totalProtein = totals.protein;
  log.totalCarbs = totals.carbs;
  log.totalFat = totals.fat;
};

const findLogForDate = (userId, date) => DailyLog.findOne({ user: userId, date });

const saveDailyLog = async (log) => {
  try {
    await log.save();
  } catch (error) {
    if (error.name === 'VersionError' || (error.code === 11000 && error.keyPattern?.date)) {
      throw createError('Dnevni unos je u međuvremenu izmijenjen. Pokušaj ponovo.', 409);
    }
    throw error;
  }
};

const getTodayLog = asyncHandler(async (req, res) => {
  const date = normalizeDate();
  const log = await findLogForDate(req.user._id, date);

  res.json({ log: log || emptyLog(req.user._id, date) });
});

const getLog = asyncHandler(async (req, res) => {
  const date = normalizeDate(req.query.date || new Date());
  const log = await findLogForDate(req.user._id, date);

  res.json({ log: log || emptyLog(req.user._id, date) });
});

const buildProductLogItem = async ({ productId, quantity, unitType }, userId) => {
  requireFields({ productId, quantity }, ['productId', 'quantity']);
  ensurePositiveNumber(quantity, 'quantity');

  const product = await FoodProduct.findOne({
    _id: productId,
    ...productAccessFilter(userId),
  });

  if (!product) {
    throw createError('Product not found', 404);
  }

  const productUnit = product.unitType || 'g';
  if (unitType !== undefined && unitType !== productUnit) {
    throw createError('Količina mora biti u jedinici proizvoda.', 400);
  }
  const nutrition = calculateFromPer100(product, quantity);

  return {
    itemType: 'product',
    product: product._id,
    nameSnapshot: product.name,
    quantity,
    unitType: productUnit,
    calories: nutrition.calories,
    protein: nutrition.protein,
    carbs: nutrition.carbs,
    fat: nutrition.fat,
  };
};

const buildRecipeLogItem = async ({ recipeId, quantity, unitType }, userId) => {
  requireFields({ recipeId, quantity }, ['recipeId', 'quantity']);
  ensureNumberBetween(quantity, 'quantity', 0.01, 100000);
  if (unitType !== undefined && unitType !== 'serving') {
    throw createError('Količina jela se unosi u porcijama.', 400);
  }

  const recipe = await Recipe.findOne({
    _id: recipeId,
    ...(await recipeAccessFilter(userId)),
  });

  if (!recipe) {
    throw createError('Recipe not found', 404);
  }

  const servings = recipe.servings || 1;
  const factor = quantity / servings;

  return {
    itemType: 'recipe',
    recipe: recipe._id,
    nameSnapshot: recipe.name,
    quantity,
    unitType: 'serving',
    calories: roundNutrition(recipe.totalCalories * factor),
    protein: roundNutrition(recipe.totalProtein * factor),
    carbs: roundNutrition(recipe.totalCarbs * factor),
    fat: roundNutrition(recipe.totalFat * factor),
  };
};

const addLogItem = asyncHandler(async (req, res) => {
  requireFields(req.body, ['date', 'mealType', 'itemType', 'quantity']);

  const { mealType, itemType } = req.body;
  const date = normalizeDate(req.body.date);

  if (!['breakfast', 'lunch', 'dinner', 'snack'].includes(mealType)) {
    throw createError('Invalid mealType', 400);
  }

  if (!['product', 'recipe', 'snapshot'].includes(itemType)) {
    throw createError('Invalid itemType', 400);
  }

  const item =
    itemType === 'product'
      ? await buildProductLogItem(req.body, req.user._id)
      : itemType === 'recipe'
        ? await buildRecipeLogItem(req.body, req.user._id)
        : buildSnapshotLogItem(req.body);

  let log = await findLogForDate(req.user._id, date);

  if (!log) {
    log = new DailyLog({
      user: req.user._id,
      date,
      meals: [],
    });
  }

  let meal = log.meals.find((mealEntry) => mealEntry.type === mealType);

  if (!meal) {
    log.meals.push({ type: mealType, items: [] });
    meal = log.meals[log.meals.length - 1];
  }

  meal.items.push(item);
  recalculateDailyLog(log);
  await saveDailyLog(log);

  res.status(201).json({
    message: 'Item added to daily log successfully',
    log,
  });
});

const replaceMealItems = asyncHandler(async (req, res) => {
  requireFields(req.body, ['date', 'items']);

  const { mealType } = req.params;
  const { items } = req.body;
  const date = normalizeDate(req.body.date);

  if (!['breakfast', 'lunch', 'dinner', 'snack'].includes(mealType)) {
    throw createError('Invalid mealType', 400);
  }
  if (!Array.isArray(items)) {
    throw createError('items must be an array', 400);
  }
  if (items.length > 100) {
    throw createError('A meal cannot contain more than 100 items', 400);
  }

  let log = await findLogForDate(req.user._id, date);

  if (!log) {
    log = new DailyLog({
      user: req.user._id,
      date,
      meals: [],
    });
  }

  const existingItems = log.meals.find((meal) => meal.type === mealType)?.items || [];
  const existingItemsById = new Map(
    existingItems.map((item) => [item._id.toString(), item])
  );
  const preparedItems = await Promise.all(items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw createError('Stavka obroka nije ispravna.', 400);
    }
    if (item.itemId !== undefined) {
      const existingItem = existingItemsById.get(item.itemId);
      if (!existingItem) {
        throw createError('Stavka obroka više nije dostupna. Ponovo otvori obrok.', 409);
      }
      existingItemsById.delete(item.itemId);
      return existingItem;
    }
    if (item.itemType === 'recipe') {
      return buildRecipeLogItem(item, req.user._id);
    }
    return buildSnapshotLogItem(item);
  }));
  replaceMealItemsInLog(log, mealType, preparedItems);
  await saveDailyLog(log);

  res.json({
    message: 'Meal saved successfully',
    log,
  });
});

const replaceMealItemsInLog = (log, mealType, items) => {
  const mealIndex = log.meals.findIndex((meal) => meal.type === mealType);

  if (items.length === 0) {
    if (mealIndex >= 0) {
      log.meals.splice(mealIndex, 1);
    }
  } else if (mealIndex >= 0) {
    log.meals[mealIndex].items = items;
  } else {
    log.meals.push({ type: mealType, items });
  }

  recalculateDailyLog(log);
};

const removeLogItem = asyncHandler(async (req, res) => {
  const log = await DailyLog.findOne({
    user: req.user._id,
    'meals.items._id': req.params.itemId,
  });

  if (!log) {
    throw createError('Daily log item not found', 404);
  }

  let removed = false;

  log.meals.forEach((meal) => {
    const originalLength = meal.items.length;
    meal.items = meal.items.filter(
      (item) => item._id.toString() !== req.params.itemId
    );

    if (meal.items.length !== originalLength) {
      removed = true;
    }
  });

  if (!removed) {
    throw createError('Daily log item not found', 404);
  }

  recalculateDailyLog(log);
  await saveDailyLog(log);

  res.json({
    message: 'Item removed from daily log successfully',
    log,
  });
});

const getProgress = asyncHandler(async (req, res) => {
  const date = normalizeDate(req.query.date || new Date());
  const [log, nutritionGoal] = await Promise.all([
    findLogForDate(req.user._id, date),
    NutritionGoal.findOne({ user: req.user._id }),
  ]);

  const dailyLog = log || emptyLog(req.user._id, date);
  const totals = {
    calories: dailyLog.totalCalories,
    protein: dailyLog.totalProtein,
    carbs: dailyLog.totalCarbs,
    fat: dailyLog.totalFat,
  };

  const remaining = nutritionGoal
    ? {
        calories: roundNutrition(nutritionGoal.dailyCalories - totals.calories),
        protein: roundNutrition(nutritionGoal.proteinGrams - totals.protein),
        carbs: roundNutrition(nutritionGoal.carbsGrams - totals.carbs),
        fat: roundNutrition(nutritionGoal.fatGrams - totals.fat),
      }
    : null;

  const percentageProgress = nutritionGoal
    ? {
        calories: roundNutrition((totals.calories / nutritionGoal.dailyCalories) * 100),
        protein: roundNutrition((totals.protein / nutritionGoal.proteinGrams) * 100),
        carbs: roundNutrition((totals.carbs / nutritionGoal.carbsGrams) * 100),
        fat: roundNutrition((totals.fat / nutritionGoal.fatGrams) * 100),
      }
    : null;

  res.json({
    date,
    totals,
    nutritionGoal,
    remaining,
    percentageProgress,
  });
});

module.exports = {
  addLogItem,
  getLog,
  getProgress,
  getTodayLog,
  removeLogItem,
  replaceMealItems,
  replaceMealItemsInLog,
};
