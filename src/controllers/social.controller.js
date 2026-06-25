const Follow = require('../models/Follow');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { createError } = require('../utils/validation');

const searchUsers = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const filter = {
    _id: { $ne: req.user._id },
  };

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const users = await User.find(filter)
    .select('-password')
    .sort({ name: 1 })
    .limit(50);

  res.json({ users });
});

const followUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  if (userId === req.user._id.toString()) {
    throw createError('User cannot follow themselves', 400);
  }

  const targetUser = await User.findById(userId).select('-password');

  if (!targetUser) {
    throw createError('User not found', 404);
  }

  const existingFollow = await Follow.findOne({
    follower: req.user._id,
    following: targetUser._id,
  });

  if (existingFollow) {
    return res.json({
      message: 'User already followed',
      following: targetUser,
    });
  }

  await Follow.create({
    follower: req.user._id,
    following: targetUser._id,
  });

  return res.status(201).json({
    message: 'User followed successfully',
    following: targetUser,
  });
});

const unfollowUser = asyncHandler(async (req, res) => {
  const follow = await Follow.findOneAndDelete({
    follower: req.user._id,
    following: req.params.userId,
  });

  if (!follow) {
    throw createError('Follow relationship not found', 404);
  }

  res.json({ message: 'User unfollowed successfully' });
});

const getFollowing = asyncHandler(async (req, res) => {
  const follows = await Follow.find({ follower: req.user._id })
    .populate('following', 'name email createdAt')
    .sort({ createdAt: -1 });

  res.json({
    following: follows.map((follow) => follow.following),
  });
});

const getFollowers = asyncHandler(async (req, res) => {
  const follows = await Follow.find({ following: req.user._id })
    .populate('follower', 'name email createdAt')
    .sort({ createdAt: -1 });

  res.json({
    followers: follows.map((follow) => follow.follower),
  });
});

module.exports = {
  followUser,
  getFollowers,
  getFollowing,
  searchUsers,
  unfollowUser,
};
