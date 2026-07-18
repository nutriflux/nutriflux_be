const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const KCAL_PER_KG = 7700;
const MAX_WEEKLY_WEIGHT_CHANGE_KG = 1;
const MIN_DAILY_CALORIES = 1200;
const MAX_DAILY_CALORIES = 10000;
const PROTEIN_CALORIE_RATIO = 0.3;
const FAT_CALORIE_RATIO = 0.25;
const CARB_CALORIE_RATIO = 0.45;

const roundNutrition = (value) => Math.round((Number(value) || 0) * 100) / 100;

const calculateNutritionGoal = (bodyProfile) => {
  const {
    heightCm,
    weightKg,
    age,
    gender,
    activityLevel,
    goalType,
    targetWeightKg,
    weeklyWeightChangeKg,
  } = bodyProfile;

  const bmr =
    gender === 'male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  const activityMultiplier = ACTIVITY_MULTIPLIERS[activityLevel];
  const tdee = bmr * activityMultiplier;

  const requestedWeeklyChange =
    goalType === 'maintain_weight'
      ? 0
      : Math.min(
          Number(weeklyWeightChangeKg) || 0.5,
          MAX_WEEKLY_WEIGHT_CHANGE_KG
        );
  const adjustmentDirection =
    goalType === 'lose_weight' ? -1 : goalType === 'gain_weight' ? 1 : 0;
  const requestedDailyAdjustment =
    adjustmentDirection * (requestedWeeklyChange * KCAL_PER_KG) / 7;
  const dailyCalories = Math.round(
    Math.min(
      Math.max(tdee + requestedDailyAdjustment, MIN_DAILY_CALORIES),
      MAX_DAILY_CALORIES
    )
  );
  const actualDailyAdjustment = dailyCalories - tdee;
  const effectiveWeeklyChange =
    adjustmentDirection === 0
      ? 0
      : Math.abs((actualDailyAdjustment * 7) / KCAL_PER_KG);
  const weightDifference = Math.abs((targetWeightKg ?? weightKg) - weightKg);
  const daysToGoal =
    effectiveWeeklyChange > 0
      ? Math.ceil((weightDifference / effectiveWeeklyChange) * 7)
      : 0;

  const proteinGrams = (dailyCalories * PROTEIN_CALORIE_RATIO) / 4;
  const fatGrams = (dailyCalories * FAT_CALORIE_RATIO) / 9;
  const carbsGrams = (dailyCalories * CARB_CALORIE_RATIO) / 4;

  return {
    bmr: roundNutrition(bmr),
    tdee: roundNutrition(tdee),
    dailyCalories,
    proteinGrams: roundNutrition(proteinGrams),
    carbsGrams: roundNutrition(carbsGrams),
    fatGrams: roundNutrition(fatGrams),
    daysToGoal,
    goalType,
    activityLevel,
    weeklyWeightChangeKg: roundNutrition(effectiveWeeklyChange),
  };
};

const buildNutritionGoalData = (nutritionPlan) => ({
  dailyCalories: nutritionPlan.dailyCalories,
  proteinGrams: nutritionPlan.proteinGrams,
  carbsGrams: nutritionPlan.carbsGrams,
  fatGrams: nutritionPlan.fatGrams,
  goalType: nutritionPlan.goalType,
});

const calculateFromPer100 = (source, quantity) => {
  const basis = source.unitType === 'piece' ? 1 : 100;

  return {
    calories: roundNutrition((source.caloriesPer100 * quantity) / basis),
    protein: roundNutrition((source.proteinPer100 * quantity) / basis),
    carbs: roundNutrition((source.carbsPer100 * quantity) / basis),
    fat: roundNutrition((source.fatPer100 * quantity) / basis),
  };
};

const sumNutrition = (items) =>
  items.reduce(
    (totals, item) => ({
      calories: roundNutrition(totals.calories + (item.calories || 0)),
      protein: roundNutrition(totals.protein + (item.protein || 0)),
      carbs: roundNutrition(totals.carbs + (item.carbs || 0)),
      fat: roundNutrition(totals.fat + (item.fat || 0)),
    }),
    {
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    }
  );

module.exports = {
  calculateFromPer100,
  calculateNutritionGoal,
  buildNutritionGoalData,
  roundNutrition,
  sumNutrition,
};
