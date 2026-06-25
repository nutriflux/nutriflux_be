const BodyProfile = require('../models/BodyProfile');
const NutritionGoal = require('../models/NutritionGoal');
const asyncHandler = require('../utils/asyncHandler');
const { calculateNutritionGoal } = require('../utils/nutrition');
const { createError, requireFields } = require('../utils/validation');

const getProfileMe = asyncHandler(async (req, res) => {
  const [bodyProfile, nutritionGoal] = await Promise.all([
    BodyProfile.findOne({ user: req.user._id }),
    NutritionGoal.findOne({ user: req.user._id }),
  ]);

  res.json({
    user: req.user,
    bodyProfile,
    nutritionGoal,
  });
});

const upsertBodyProfile = asyncHandler(async (req, res) => {
  requireFields(req.body, [
    'heightCm',
    'weightKg',
    'age',
    'gender',
    'activityLevel',
    'goalType',
  ]);

  const bodyProfile = await BodyProfile.findOneAndUpdate(
    { user: req.user._id },
    {
      user: req.user._id,
      heightCm: req.body.heightCm,
      weightKg: req.body.weightKg,
      targetWeightKg: req.body.targetWeightKg,
      age: req.body.age,
      gender: req.body.gender,
      activityLevel: req.body.activityLevel,
      goalType: req.body.goalType,
      weeklyWeightChangeKg: req.body.weeklyWeightChangeKg,
    },
    {
      new: true,
      runValidators: true,
      upsert: true,
    }
  );

  res.json({
    message: 'Body profile saved successfully',
    bodyProfile,
  });
});

const calculateGoal = asyncHandler(async (req, res) => {
  const bodyProfile = await BodyProfile.findOne({ user: req.user._id });

  if (!bodyProfile) {
    throw createError('Body profile is required before calculating goals', 404);
  }

  res.json({
    nutritionGoal: calculateNutritionGoal(bodyProfile),
  });
});

const upsertNutritionGoal = asyncHandler(async (req, res) => {
  let {
    dailyCalories,
    proteinGrams,
    carbsGrams,
    fatGrams,
    goalType,
  } = req.body;

  if (
    dailyCalories === undefined ||
    proteinGrams === undefined ||
    carbsGrams === undefined ||
    fatGrams === undefined ||
    goalType === undefined
  ) {
    const bodyProfile = await BodyProfile.findOne({ user: req.user._id });

    if (!bodyProfile) {
      throw createError(
        'Body profile is required when nutrition goal values are not provided',
        400
      );
    }

    const calculatedGoal = calculateNutritionGoal(bodyProfile);
    dailyCalories = dailyCalories ?? calculatedGoal.dailyCalories;
    proteinGrams = proteinGrams ?? calculatedGoal.proteinGrams;
    carbsGrams = carbsGrams ?? calculatedGoal.carbsGrams;
    fatGrams = fatGrams ?? calculatedGoal.fatGrams;
    goalType = goalType ?? calculatedGoal.goalType;
  }

  requireFields(
    { dailyCalories, proteinGrams, carbsGrams, fatGrams, goalType },
    ['dailyCalories', 'proteinGrams', 'carbsGrams', 'fatGrams', 'goalType']
  );

  const nutritionGoal = await NutritionGoal.findOneAndUpdate(
    { user: req.user._id },
    {
      user: req.user._id,
      dailyCalories,
      proteinGrams,
      carbsGrams,
      fatGrams,
      goalType,
    },
    {
      new: true,
      runValidators: true,
      upsert: true,
    }
  );

  res.json({
    message: 'Nutrition goal saved successfully',
    nutritionGoal,
  });
});

module.exports = {
  calculateGoal,
  getProfileMe,
  upsertBodyProfile,
  upsertNutritionGoal,
};
