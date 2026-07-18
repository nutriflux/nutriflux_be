const BodyProfile = require('../models/BodyProfile');
const NutritionGoal = require('../models/NutritionGoal');
const asyncHandler = require('../utils/asyncHandler');
const {
  buildNutritionGoalData,
  calculateNutritionGoal,
} = require('../utils/nutrition');
const { validateBodyProfile } = require('../utils/profileValidation');
const { createError } = require('../utils/validation');

const nutritionGoalMatches = (nutritionGoal, expected) =>
  nutritionGoal &&
  nutritionGoal.goalType === expected.goalType &&
  ['dailyCalories', 'proteinGrams', 'carbsGrams', 'fatGrams'].every(
    (field) => Math.abs(nutritionGoal[field] - expected[field]) < 0.01
  );

const syncNutritionGoal = async (userId, nutritionPlan, currentGoal) => {
  const nutritionGoalData = buildNutritionGoalData(nutritionPlan);
  if (nutritionGoalMatches(currentGoal, nutritionGoalData)) {
    return currentGoal;
  }

  return NutritionGoal.findOneAndUpdate(
    { user: userId },
    { user: userId, ...nutritionGoalData },
    { new: true, runValidators: true, upsert: true }
  );
};

const getProfileMe = asyncHandler(async (req, res) => {
  const [bodyProfile, nutritionGoal] = await Promise.all([
    BodyProfile.findOne({ user: req.user._id }),
    NutritionGoal.findOne({ user: req.user._id }),
  ]);

  const nutritionPlan = bodyProfile
    ? calculateNutritionGoal(bodyProfile)
    : null;
  const synchronizedGoal = nutritionPlan
    ? await syncNutritionGoal(req.user._id, nutritionPlan, nutritionGoal)
    : nutritionGoal;

  res.json({
    user: req.user,
    bodyProfile,
    nutritionGoal: synchronizedGoal,
    nutritionPlan,
  });
});

const upsertBodyProfile = asyncHandler(async (req, res) => {
  const bodyProfileData = validateBodyProfile(req.body);

  const bodyProfile = await BodyProfile.findOneAndUpdate(
    { user: req.user._id },
    {
      user: req.user._id,
      ...bodyProfileData,
    },
    {
      new: true,
      runValidators: true,
      upsert: true,
    }
  );
  const nutritionPlan = calculateNutritionGoal(bodyProfile);
  const nutritionGoal = await syncNutritionGoal(
    req.user._id,
    nutritionPlan
  );

  res.json({
    message: 'Body profile saved successfully',
    bodyProfile,
    nutritionGoal,
    nutritionPlan,
  });
});

const calculateGoal = asyncHandler(async (req, res) => {
  const bodyProfile = await BodyProfile.findOne({ user: req.user._id });

  if (!bodyProfile) {
    throw createError('Body profile is required before calculating goals', 404);
  }

  const nutritionPlan = calculateNutritionGoal(bodyProfile);
  res.json({
    nutritionGoal: buildNutritionGoalData(nutritionPlan),
    nutritionPlan,
  });
});

const upsertNutritionGoal = asyncHandler(async (req, res) => {
  const bodyProfile = await BodyProfile.findOne({ user: req.user._id });
  if (!bodyProfile) {
    throw createError(
      'Body profile is required before calculating nutrition goals',
      400
    );
  }

  // Client-provided calorie and macro values are intentionally ignored.
  const nutritionPlan = calculateNutritionGoal(bodyProfile);
  const nutritionGoal = await syncNutritionGoal(
    req.user._id,
    nutritionPlan
  );

  res.json({
    message: 'Nutrition goal saved successfully',
    nutritionGoal,
    nutritionPlan,
  });
});

module.exports = {
  calculateGoal,
  getProfileMe,
  upsertBodyProfile,
  upsertNutritionGoal,
};
