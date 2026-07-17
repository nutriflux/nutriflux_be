const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const BodyProfile = require('../models/BodyProfile');
const NutritionGoal = require('../models/NutritionGoal');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const {
  validateBodyProfile,
  validateNutritionGoal,
} = require('../utils/profileValidation');
const {
  createError,
  ensureEmail,
  ensureString,
  requireFields,
} = require('../utils/validation');

const getPublicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const createToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw createError('JWT_SECRET is not configured', 500);
  }

  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
};

const validatePassword = (password, { registration = false } = {}) => {
  if (typeof password !== 'string' || password.length === 0) {
    throw createError('password must be a non-empty string', 400);
  }

  if (registration && password.length < 8) {
    throw createError('password must contain at least 8 characters', 400);
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw createError('password must not exceed 72 bytes', 400);
  }

  return password;
};

const register = asyncHandler(async (req, res) => {
  if (!process.env.JWT_SECRET) {
    throw createError('JWT_SECRET is not configured', 500);
  }

  requireFields(req.body, ['name', 'email', 'password']);

  const name = ensureString(req.body.name, 'name', {
    minLength: 2,
    maxLength: 60,
  });
  const normalizedEmail = ensureEmail(req.body.email);
  const password = validatePassword(req.body.password, { registration: true });
  const hasBodyProfile = req.body.bodyProfile !== undefined;
  const hasNutritionGoal = req.body.nutritionGoal !== undefined;

  if (hasBodyProfile !== hasNutritionGoal) {
    throw createError(
      'bodyProfile and nutritionGoal must be provided together',
      400
    );
  }

  const bodyProfile = hasBodyProfile
    ? validateBodyProfile(req.body.bodyProfile, { requireGoalDetails: true })
    : null;
  const nutritionGoal = hasNutritionGoal
    ? validateNutritionGoal(req.body.nutritionGoal)
    : null;

  if (bodyProfile && bodyProfile.goalType !== nutritionGoal.goalType) {
    throw createError(
      'bodyProfile and nutritionGoal must use the same goalType',
      400
    );
  }

  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    throw createError('Nalog sa ovom email adresom već postoji.', 409);
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  let user;
  let savedBodyProfile;
  let savedNutritionGoal;

  try {
    user = await User.create({
      name,
      email: normalizedEmail,
      password: hashedPassword,
    });

    if (bodyProfile && nutritionGoal) {
      [savedBodyProfile, savedNutritionGoal] = await Promise.all([
        BodyProfile.create({ user: user._id, ...bodyProfile }),
        NutritionGoal.create({ user: user._id, ...nutritionGoal }),
      ]);
    }
  } catch (error) {
    if (user) {
      await Promise.allSettled([
        BodyProfile.deleteOne({ user: user._id }),
        NutritionGoal.deleteOne({ user: user._id }),
        User.deleteOne({ _id: user._id }),
      ]);
    }

    throw error;
  }

  res.status(201).json({
    message: 'Nalog je uspješno kreiran.',
    token: createToken(user._id),
    user: getPublicUser(user),
    profileComplete: Boolean(savedBodyProfile && savedNutritionGoal),
  });
});

const login = asyncHandler(async (req, res) => {
  requireFields(req.body, ['email', 'password']);

  const email = ensureEmail(req.body.email);
  const password = validatePassword(req.body.password);
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    throw createError('Email ili lozinka nisu ispravni.', 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);

  if (!isPasswordValid) {
    throw createError('Email ili lozinka nisu ispravni.', 401);
  }

  res.json({
    token: createToken(user._id),
    user: getPublicUser(user),
  });
});

module.exports = {
  getPublicUser,
  login,
  register,
};
