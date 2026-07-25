const Follow = require('../models/Follow');
const RecipeLike = require('../models/RecipeLike');

const idOf = (value) => value?._id?.toString?.() || value?.toString?.() || '';

const normalizedVisibility = (recipe) =>
  recipe.visibility === 'followers' ? 'following' : recipe.visibility;

const canLikeWithRelationships = (
  recipe,
  viewerId,
  mutualAuthorIds = new Set()
) => {
  const visibility = normalizedVisibility(recipe);
  const authorId = idOf(recipe.author);
  const viewer = idOf(viewerId);

  if (visibility === 'private') {
    return false;
  }
  if (visibility === 'public' || authorId === viewer) {
    return true;
  }
  return mutualAuthorIds.has(authorId);
};

const getMutualAuthorIds = async (recipes, viewerId) => {
  const viewer = idOf(viewerId);
  const restrictedAuthorIds = [
    ...new Set(
      recipes
        .filter((recipe) => normalizedVisibility(recipe) === 'following')
        .map((recipe) => idOf(recipe.author))
        .filter((authorId) => authorId && authorId !== viewer)
    ),
  ];

  if (restrictedAuthorIds.length === 0) {
    return new Set();
  }

  const [outgoing, incoming] = await Promise.all([
    Follow.find({
      follower: viewerId,
      following: { $in: restrictedAuthorIds },
    })
      .select('following')
      .lean(),
    Follow.find({
      follower: { $in: restrictedAuthorIds },
      following: viewerId,
    })
      .select('follower')
      .lean(),
  ]);

  const outgoingIds = new Set(outgoing.map((follow) => idOf(follow.following)));
  return new Set(
    incoming
      .map((follow) => idOf(follow.follower))
      .filter((authorId) => outgoingIds.has(authorId))
  );
};

const getRecipeEngagementMap = async (recipes, viewerId) => {
  if (!recipes.length) {
    return new Map();
  }

  const recipeIds = recipes.map((recipe) => recipe._id);
  const [counts, viewerLikes, mutualAuthorIds] = await Promise.all([
    RecipeLike.aggregate([
      { $match: { recipe: { $in: recipeIds } } },
      { $group: { _id: '$recipe', count: { $sum: 1 } } },
    ]),
    RecipeLike.find({
      user: viewerId,
      recipe: { $in: recipeIds },
    })
      .select('recipe')
      .lean(),
    getMutualAuthorIds(recipes, viewerId),
  ]);

  const countByRecipe = new Map(
    counts.map((item) => [idOf(item._id), item.count])
  );
  const likedRecipeIds = new Set(
    viewerLikes.map((like) => idOf(like.recipe))
  );

  return new Map(
    recipes.map((recipe) => {
      const recipeId = idOf(recipe);
      return [
        recipeId,
        {
          likeCount: countByRecipe.get(recipeId) || 0,
          likedByMe: likedRecipeIds.has(recipeId),
          canLike: canLikeWithRelationships(
            recipe,
            viewerId,
            mutualAuthorIds
          ),
        },
      ];
    })
  );
};

const getRecipeEngagement = async (recipe, viewerId) => {
  const engagementMap = await getRecipeEngagementMap([recipe], viewerId);
  return engagementMap.get(idOf(recipe));
};

const canViewerLikeRecipe = async (recipe, viewerId) => {
  const visibility = normalizedVisibility(recipe);
  const authorId = idOf(recipe.author);
  const viewer = idOf(viewerId);

  if (visibility === 'private') {
    return false;
  }
  if (visibility === 'public' || authorId === viewer) {
    return true;
  }

  const [viewerFollowsAuthor, authorFollowsViewer] = await Promise.all([
    Follow.exists({ follower: viewerId, following: recipe.author }),
    Follow.exists({ follower: recipe.author, following: viewerId }),
  ]);
  return Boolean(viewerFollowsAuthor && authorFollowsViewer);
};

module.exports = {
  canLikeWithRelationships,
  canViewerLikeRecipe,
  getRecipeEngagement,
  getRecipeEngagementMap,
};
