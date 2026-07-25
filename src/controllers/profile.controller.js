const BodyProfile = require('../models/BodyProfile');
const Follow = require('../models/Follow');
const NutritionGoal = require('../models/NutritionGoal');
const Recipe = require('../models/Recipe');
const User = require('../models/User');
const { ImageKitService } = require('../services/imageKit.service');
const asyncHandler = require('../utils/asyncHandler');
const {
  buildNutritionGoalData,
  calculateNutritionGoal,
} = require('../utils/nutrition');
const { validateBodyProfile } = require('../utils/profileValidation');
const {
  createError,
  ensureString,
  requireFields,
} = require('../utils/validation');

const imageKitService = new ImageKitService();

const serializeProfileUser = (user) => {
  const nameParts = user.name.trim().split(/\s+/);
  const firstName = user.firstName || nameParts[0] || user.name;
  const lastName = user.lastName || nameParts.slice(1).join(' ');
  return {
    id: user._id.toString(),
    name: user.name,
    firstName,
    lastName,
    displayName: [firstName, lastName].filter(Boolean).join(' '),
    email: user.email,
    avatarUrl: user.avatarUrl || null,
    avatarThumbnailUrl: user.avatarThumbnailUrl || user.avatarUrl || null,
    createdAt: user.createdAt,
  };
};

const profileStats = async (userId) => {
  const [followerCount, followingCount, recipeCount] = await Promise.all([
    Follow.countDocuments({ following: userId }),
    Follow.countDocuments({ follower: userId }),
    Recipe.countDocuments({ author: userId }),
  ]);
  return { followerCount, followingCount, recipeCount };
};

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
  const [bodyProfile, nutritionGoal, stats] = await Promise.all([
    BodyProfile.findOne({ user: req.user._id }),
    NutritionGoal.findOne({ user: req.user._id }),
    profileStats(req.user._id),
  ]);

  const nutritionPlan = bodyProfile
    ? calculateNutritionGoal(bodyProfile)
    : null;
  const synchronizedGoal = nutritionPlan
    ? await syncNutritionGoal(req.user._id, nutritionPlan, nutritionGoal)
    : nutritionGoal;

  res.json({
    user: serializeProfileUser(req.user),
    stats,
    bodyProfile,
    nutritionGoal: synchronizedGoal,
    nutritionPlan,
  });
});

const updateAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw createError('Odaberi profilnu sliku.', 400);
  }

  const user = await User.findById(req.user._id).select('+avatarFileId');
  const oldFileId = user.avatarFileId;
  const uploaded = await imageKitService.uploadAvatar(req.file, user._id);

  try {
    user.avatarUrl = uploaded.url;
    user.avatarThumbnailUrl = uploaded.thumbnailUrl;
    user.avatarFileId = uploaded.fileId;
    await user.save();
  } catch (error) {
    await imageKitService.deleteFile(uploaded.fileId).catch(() => {});
    throw error;
  }

  if (oldFileId) {
    await imageKitService.deleteFile(oldFileId).catch(() => {});
  }

  res.json({
    message: 'Profilna slika je ažurirana.',
    user: serializeProfileUser(user),
  });
});

const updateAccount = asyncHandler(async (req, res) => {
  requireFields(req.body, ['firstName', 'lastName']);
  const firstName = ensureString(req.body.firstName, 'firstName', {
    minLength: 2,
    maxLength: 60,
  });
  const lastName = ensureString(req.body.lastName, 'lastName', {
    minLength: 2,
    maxLength: 60,
  });

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { firstName, lastName },
    { new: true, runValidators: true }
  );

  res.json({
    message: 'Podaci profila su ažurirani.',
    user: serializeProfileUser(user),
  });
});

const deleteAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+avatarFileId');
  const oldFileId = user.avatarFileId;

  user.avatarUrl = undefined;
  user.avatarThumbnailUrl = undefined;
  user.avatarFileId = undefined;
  await user.save();

  if (oldFileId) {
    await imageKitService.deleteFile(oldFileId).catch(() => {});
  }

  res.json({
    message: 'Profilna slika je uklonjena.',
    user: serializeProfileUser(user),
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
  deleteAvatar,
  getProfileMe,
  updateAccount,
  updateAvatar,
  upsertBodyProfile,
  upsertNutritionGoal,
};
