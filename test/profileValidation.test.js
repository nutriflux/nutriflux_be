const test = require('node:test');
const assert = require('node:assert/strict');

const {
  validateBodyProfile,
  validateNutritionGoal,
} = require('../src/utils/profileValidation');

const validBodyProfile = {
  heightCm: 180,
  weightKg: 82,
  targetWeightKg: 78,
  age: 30,
  gender: 'male',
  activityLevel: 'moderate',
  goalType: 'lose_weight',
  weeklyWeightChangeKg: 0.5,
};

test('validateBodyProfile accepts and sanitizes complete registration data', () => {
  assert.deepEqual(
    validateBodyProfile(validBodyProfile, { requireGoalDetails: true }),
    validBodyProfile
  );
});

test('validateBodyProfile fills maintenance target and removes weekly change', () => {
  const result = validateBodyProfile({
    ...validBodyProfile,
    goalType: 'maintain_weight',
    targetWeightKg: undefined,
  });

  assert.equal(result.targetWeightKg, result.weightKg);
  assert.equal(result.weeklyWeightChangeKg, undefined);
});

test('validateBodyProfile rejects a target in the wrong direction', () => {
  assert.throws(
    () =>
      validateBodyProfile(
        { ...validBodyProfile, targetWeightKg: 90 },
        { requireGoalDetails: true }
      ),
    /lower than weightKg/
  );
});

test('validateBodyProfile rejects a pace above 1 kg per week', () => {
  assert.throws(
    () =>
      validateBodyProfile(
        { ...validBodyProfile, weeklyWeightChangeKg: 1.1 },
        { requireGoalDetails: true }
      ),
    /weeklyWeightChangeKg/
  );
});

test('validateNutritionGoal rejects invalid macro values', () => {
  assert.throws(
    () =>
      validateNutritionGoal({
        dailyCalories: 2200,
        proteinGrams: -1,
        carbsGrams: 250,
        fatGrams: 70,
        goalType: 'lose_weight',
      }),
    /proteinGrams/
  );
});
