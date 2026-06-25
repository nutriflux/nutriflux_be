const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const roundNutrition = (value) => Math.round((Number(value) || 0) * 100) / 100;

const calculateNutritionGoal = (bodyProfile) => {
  const {
    heightCm,
    weightKg,
    age,
    gender,
    activityLevel,
    goalType,
  } = bodyProfile;

  const bmr =
    gender === 'male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  const activityMultiplier = ACTIVITY_MULTIPLIERS[activityLevel];
  const tdee = bmr * activityMultiplier;

  let dailyCalories = tdee;
  if (goalType === 'lose_weight') {
    dailyCalories -= 500;
  }
  if (goalType === 'gain_weight') {
    dailyCalories += 500;
  }

  dailyCalories = Math.max(dailyCalories, 1200);

  const proteinGrams = weightKg * 1.8;
  const fatGrams = (dailyCalories * 0.25) / 9;
  const proteinCalories = proteinGrams * 4;
  const fatCalories = fatGrams * 9;
  const carbsGrams = Math.max((dailyCalories - proteinCalories - fatCalories) / 4, 0);

  return {
    dailyCalories: Math.round(dailyCalories),
    proteinGrams: roundNutrition(proteinGrams),
    carbsGrams: roundNutrition(carbsGrams),
    fatGrams: roundNutrition(fatGrams),
    goalType,
  };
};

const calculateFromPer100 = (source, quantity) => ({
  calories: roundNutrition((source.caloriesPer100 * quantity) / 100),
  protein: roundNutrition((source.proteinPer100 * quantity) / 100),
  carbs: roundNutrition((source.carbsPer100 * quantity) / 100),
  fat: roundNutrition((source.fatPer100 * quantity) / 100),
});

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
  roundNutrition,
  sumNutrition,
};
