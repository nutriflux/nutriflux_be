const productAccessFilter = (userId) => ({
  $or: [{ isPublic: true }, { source: 'external' }, { createdBy: userId }],
});

const recipeAccessFilter = (userId) => ({
  // TODO: replace followers visibility with follow-based access filtering.
  $or: [{ author: userId }, { visibility: { $in: ['public', 'followers'] } }],
});

module.exports = {
  productAccessFilter,
  recipeAccessFilter,
};
