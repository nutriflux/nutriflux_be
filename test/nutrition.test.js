const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildNutritionGoalData,
  calculateNutritionGoal,
} = require('../src/utils/nutrition');

const profile = {
  heightCm: 180,
  weightKg: 82,
  targetWeightKg: 78,
  age: 30,
  gender: 'male',
  activityLevel: 'moderate',
  goalType: 'lose_weight',
  weeklyWeightChangeKg: 0.5,
};

test('nutrition plan uses Mifflin-St Jeor and the selected weekly pace', () => {
  const plan = calculateNutritionGoal(profile);

  assert.equal(plan.bmr, 1800);
  assert.equal(plan.tdee, 2790);
  assert.equal(plan.dailyCalories, 2240);
  assert.equal(plan.weeklyWeightChangeKg, 0.5);
  assert.equal(plan.daysToGoal, 56);
});

test('macro calories match the daily target and stay at 30/25/45 percent', () => {
  const plan = calculateNutritionGoal(profile);
  const macroCalories =
    plan.proteinGrams * 4 + plan.fatGrams * 9 + plan.carbsGrams * 4;

  assert.ok(Math.abs(macroCalories - plan.dailyCalories) < 0.05);
  assert.equal(plan.proteinGrams, 168);
  assert.equal(plan.fatGrams, 62.22);
  assert.equal(plan.carbsGrams, 252);
});

test('calorie floor reduces the effective pace instead of promising it', () => {
  const plan = calculateNutritionGoal({
    ...profile,
    heightCm: 160,
    weightKg: 50,
    targetWeightKg: 45,
    gender: 'female',
    activityLevel: 'sedentary',
    weeklyWeightChangeKg: 1,
  });

  assert.equal(plan.dailyCalories, 1200);
  assert.equal(plan.weeklyWeightChangeKg, 0.21);
  assert.equal(plan.daysToGoal, 170);
});

test('legacy excessive pace is capped and persistence keeps only goal fields', () => {
  const plan = calculateNutritionGoal({
    ...profile,
    weeklyWeightChangeKg: 2,
  });

  assert.ok(plan.weeklyWeightChangeKg <= 1);
  assert.deepEqual(buildNutritionGoalData(plan), {
    dailyCalories: plan.dailyCalories,
    proteinGrams: plan.proteinGrams,
    carbsGrams: plan.carbsGrams,
    fatGrams: plan.fatGrams,
    goalType: 'lose_weight',
  });
});
