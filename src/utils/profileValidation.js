const {
  createError,
  ensureNumberBetween,
  ensureOneOf,
  requireFields,
} = require('./validation');

const GENDERS = ['male', 'female'];
const ACTIVITY_LEVELS = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
];
const GOAL_TYPES = ['lose_weight', 'maintain_weight', 'gain_weight'];

const validateBodyProfile = (payload, { requireGoalDetails = false } = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createError('bodyProfile must be an object', 400);
  }

  requireFields(payload, [
    'heightCm',
    'weightKg',
    'age',
    'gender',
    'activityLevel',
    'goalType',
  ]);

  const heightCm = ensureNumberBetween(payload.heightCm, 'heightCm', 100, 250);
  const weightKg = ensureNumberBetween(payload.weightKg, 'weightKg', 30, 350);
  const age = ensureNumberBetween(payload.age, 'age', 13, 120);
  const gender = ensureOneOf(payload.gender, 'gender', GENDERS);
  const activityLevel = ensureOneOf(
    payload.activityLevel,
    'activityLevel',
    ACTIVITY_LEVELS
  );
  const goalType = ensureOneOf(payload.goalType, 'goalType', GOAL_TYPES);

  let targetWeightKg = payload.targetWeightKg;
  let weeklyWeightChangeKg = payload.weeklyWeightChangeKg;

  if (goalType === 'maintain_weight') {
    targetWeightKg = targetWeightKg ?? weightKg;
    ensureNumberBetween(targetWeightKg, 'targetWeightKg', 30, 350);
    weeklyWeightChangeKg = undefined;
  } else {
    if (requireGoalDetails) {
      requireFields(payload, ['targetWeightKg', 'weeklyWeightChangeKg']);
    }

    if (targetWeightKg !== undefined && targetWeightKg !== null) {
      ensureNumberBetween(targetWeightKg, 'targetWeightKg', 30, 350);
    }

    if (weeklyWeightChangeKg !== undefined && weeklyWeightChangeKg !== null) {
      ensureNumberBetween(
        weeklyWeightChangeKg,
        'weeklyWeightChangeKg',
        0.1,
        1
      );
    }

    if (
      targetWeightKg !== undefined &&
      goalType === 'lose_weight' &&
      targetWeightKg >= weightKg
    ) {
      throw createError(
        'targetWeightKg must be lower than weightKg for weight loss',
        400
      );
    }

    if (
      targetWeightKg !== undefined &&
      goalType === 'gain_weight' &&
      targetWeightKg <= weightKg
    ) {
      throw createError(
        'targetWeightKg must be higher than weightKg for weight gain',
        400
      );
    }
  }

  return {
    heightCm,
    weightKg,
    targetWeightKg,
    age: Math.round(age),
    gender,
    activityLevel,
    goalType,
    weeklyWeightChangeKg,
  };
};

const validateNutritionGoal = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createError('nutritionGoal must be an object', 400);
  }

  requireFields(payload, [
    'dailyCalories',
    'proteinGrams',
    'carbsGrams',
    'fatGrams',
    'goalType',
  ]);

  return {
    dailyCalories: ensureNumberBetween(
      payload.dailyCalories,
      'dailyCalories',
      800,
      10000
    ),
    proteinGrams: ensureNumberBetween(
      payload.proteinGrams,
      'proteinGrams',
      0,
      1000
    ),
    carbsGrams: ensureNumberBetween(payload.carbsGrams, 'carbsGrams', 0, 2000),
    fatGrams: ensureNumberBetween(payload.fatGrams, 'fatGrams', 0, 1000),
    goalType: ensureOneOf(payload.goalType, 'goalType', GOAL_TYPES),
  };
};

module.exports = {
  ACTIVITY_LEVELS,
  GENDERS,
  GOAL_TYPES,
  validateBodyProfile,
  validateNutritionGoal,
};
