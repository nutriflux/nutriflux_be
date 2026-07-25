const mongoose = require('mongoose');

const recipeLikeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipe: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Recipe',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

recipeLikeSchema.index({ user: 1, recipe: 1 }, { unique: true });
recipeLikeSchema.index({ recipe: 1 });

module.exports = mongoose.model('RecipeLike', recipeLikeSchema);
