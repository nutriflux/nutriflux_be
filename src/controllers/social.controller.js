const Follow = require('../models/Follow');
const Recipe = require('../models/Recipe');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const {
  getRecipeEngagementMap,
} = require('../services/recipeEngagement.service');
const { recipeAccessFilter } = require('../utils/accessFilters');
const {
  cursorFilter,
  pageFromDocuments,
  parseLimit,
  parsePage,
} = require('../utils/pagination');
const { escapeRegex } = require('../utils/productSearch');
const { serializeRecipe } = require('../utils/recipeSerializer');
const { createError, ensureString } = require('../utils/validation');

const relationshipFor = async (viewerId, userId) => {
  const [isFollowing, isFollowedBy] = await Promise.all([
    Follow.exists({ follower: viewerId, following: userId }),
    Follow.exists({ follower: userId, following: viewerId }),
  ]);

  return {
    isFollowing: Boolean(isFollowing),
    isFollowedBy: Boolean(isFollowedBy),
    isMutual: Boolean(isFollowing && isFollowedBy),
  };
};

const serializeUser = (user, relationship = {}) => ({
  id: user._id.toString(),
  name: user.name,
  avatarUrl: user.avatarUrl || null,
  avatarThumbnailUrl: user.avatarThumbnailUrl || user.avatarUrl || null,
  createdAt: user.createdAt,
  isFollowing: Boolean(relationship.isFollowing),
  isFollowedBy: Boolean(relationship.isFollowedBy),
  isMutual: Boolean(relationship.isMutual),
});

const searchUsers = asyncHandler(async (req, res) => {
  const page = parsePage(req.query.page);
  const limit = parseLimit(req.query.limit, { defaultValue: 15, max: 30 });
  const search = ensureString(req.query.search, 'search', {
    minLength: 2,
    maxLength: 60,
  });
  const pattern = new RegExp(escapeRegex(search), 'i');
  const filter = {
    _id: { $ne: req.user._id },
    $or: [{ name: pattern }, { email: pattern }],
  };

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name avatarUrl avatarThumbnailUrl createdAt')
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  const ids = users.map((user) => user._id);
  const relationships = await Follow.find({
    $or: [
      { follower: req.user._id, following: { $in: ids } },
      { follower: { $in: ids }, following: req.user._id },
    ],
  }).lean();

  const relationByUser = new Map();
  for (const user of users) {
    relationByUser.set(user.id, { isFollowing: false, isFollowedBy: false });
  }
  for (const relation of relationships) {
    if (relation.follower.toString() === req.user._id.toString()) {
      relationByUser.get(relation.following.toString()).isFollowing = true;
    } else {
      relationByUser.get(relation.follower.toString()).isFollowedBy = true;
    }
  }

  res.json({
    users: users.map((user) => {
      const relationship = relationByUser.get(user.id);
      relationship.isMutual =
        relationship.isFollowing && relationship.isFollowedBy;
      return serializeUser(user, relationship);
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  });
});

const getUserProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId).select(
    'name avatarUrl avatarThumbnailUrl createdAt'
  );
  if (!user) {
    throw createError('Korisnik nije pronađen.', 404);
  }

  const accessFilter = await recipeAccessFilter(req.user._id);
  const [relationship, followerCount, followingCount, visibleRecipeCount] =
    await Promise.all([
      relationshipFor(req.user._id, user._id),
      Follow.countDocuments({ following: user._id }),
      Follow.countDocuments({ follower: user._id }),
      Recipe.countDocuments({ author: user._id, ...accessFilter }),
    ]);

  res.json({
    user: {
      ...serializeUser(user, relationship),
      isMe: user._id.toString() === req.user._id.toString(),
      followerCount,
      followingCount,
      visibleRecipeCount,
    },
  });
});

const getUserRecipes = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId).select('_id');
  if (!user) {
    throw createError('Korisnik nije pronađen.', 404);
  }

  const limit = parseLimit(req.query.limit);
  const documents = await Recipe.find({
    $and: [
      { author: user._id },
      await recipeAccessFilter(req.user._id),
      cursorFilter(req.query.cursor),
    ],
  })
    .populate('author', 'name avatarUrl avatarThumbnailUrl')
    .sort({ _id: -1 })
    .limit(limit + 1);
  const page = pageFromDocuments(documents, limit);
  const engagementByRecipe = await getRecipeEngagementMap(
    page.items,
    req.user._id
  );

  res.json({
    recipes: page.items.map((recipe) =>
      serializeRecipe(recipe, req.user._id, {
        engagement: engagementByRecipe.get(recipe.id),
      })
    ),
    pagination: page.pagination,
  });
});

const followUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  if (userId === req.user._id.toString()) {
    throw createError('Ne možeš pratiti samoga sebe.', 400);
  }

  const targetUser = await User.findById(userId).select(
    'name avatarUrl avatarThumbnailUrl createdAt'
  );
  if (!targetUser) {
    throw createError('Korisnik nije pronađen.', 404);
  }

  await Follow.findOneAndUpdate(
    { follower: req.user._id, following: targetUser._id },
    { $setOnInsert: { follower: req.user._id, following: targetUser._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const relationship = await relationshipFor(req.user._id, targetUser._id);
  return res.status(201).json({
    message: 'Korisnika sada pratiš.',
    user: serializeUser(targetUser, relationship),
  });
});

const unfollowUser = asyncHandler(async (req, res) => {
  const targetUser = await User.findById(req.params.userId).select(
    'name avatarUrl avatarThumbnailUrl createdAt'
  );
  if (!targetUser) {
    throw createError('Korisnik nije pronađen.', 404);
  }

  await Follow.findOneAndDelete({
    follower: req.user._id,
    following: targetUser._id,
  });

  const relationship = await relationshipFor(req.user._id, targetUser._id);
  res.json({
    message: 'Korisnika više ne pratiš.',
    user: serializeUser(targetUser, relationship),
  });
});

const getFollowing = asyncHandler(async (req, res) => {
  const page = parsePage(req.query.page);
  const limit = parseLimit(req.query.limit, {
    defaultValue: 20,
    max: 50,
  });
  const filter = { follower: req.user._id };
  const [follows, total] = await Promise.all([
    Follow.find(filter)
      .populate(
        'following',
        'name avatarUrl avatarThumbnailUrl createdAt'
      )
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Follow.countDocuments(filter),
  ]);
  const users = follows
    .map((follow) => follow.following)
    .filter(Boolean);
  const followedBackIds = new Set(
    (
      await Follow.find({
        follower: { $in: users.map((user) => user._id) },
        following: req.user._id,
      }).distinct('follower')
    ).map((id) => id.toString())
  );

  res.json({
    following: users.map((user) => {
      const isFollowedBy = followedBackIds.has(user.id);
      return serializeUser(user, {
        isFollowing: true,
        isFollowedBy,
        isMutual: isFollowedBy,
      });
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  });
});

const getFollowers = asyncHandler(async (req, res) => {
  const page = parsePage(req.query.page);
  const limit = parseLimit(req.query.limit, {
    defaultValue: 20,
    max: 50,
  });
  const filter = { following: req.user._id };
  const [follows, total] = await Promise.all([
    Follow.find(filter)
      .populate(
        'follower',
        'name avatarUrl avatarThumbnailUrl createdAt'
      )
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Follow.countDocuments(filter),
  ]);
  const users = follows.map((follow) => follow.follower).filter(Boolean);
  const followingIds = new Set(
    (
      await Follow.find({
        follower: req.user._id,
        following: { $in: users.map((user) => user._id) },
      }).distinct('following')
    ).map((id) => id.toString())
  );

  res.json({
    followers: users.map((user) => {
      const isFollowing = followingIds.has(user.id);
      return serializeUser(user, {
        isFollowing,
        isFollowedBy: true,
        isMutual: isFollowing,
      });
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    },
  });
});

module.exports = {
  followUser,
  getFollowers,
  getFollowing,
  getUserProfile,
  getUserRecipes,
  searchUsers,
  unfollowUser,
};
