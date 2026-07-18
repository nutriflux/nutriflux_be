const mongoose = require('mongoose');

const recipeCollectionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    recipes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Recipe',
      },
    ],
  },
  {
    timestamps: true,
  }
);

recipeCollectionSchema.index({ user: 1 });
recipeCollectionSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('RecipeCollection', recipeCollectionSchema);
