const Follow = require('../models/Follow');

const productAccessFilter = (userId) => ({
  $or: [
    { isPublic: true, source: { $ne: 'manual' } },
    { source: 'external' },
    { createdBy: userId },
  ],
});

const recipeAccessFilter = async (userId) => {
  // A `following` recipe is visible to people the author follows. Looking up
  // follower IDs where the viewer is the followed user gives those authors.
  const authorsFollowingViewer = await Follow.find({ following: userId }).distinct(
    'follower'
  );

  return {
    $or: [
      { author: userId },
      { visibility: 'public' },
      {
        visibility: { $in: ['following', 'followers'] },
        author: { $in: authorsFollowingViewer },
      },
    ],
  };
};

module.exports = {
  productAccessFilter,
  recipeAccessFilter,
};
