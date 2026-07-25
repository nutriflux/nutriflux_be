const mongoose = require('mongoose');

const recipeIngredientSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodProduct',
      required: true,
    },
    nameSnapshot: {
      type: String,
      trim: true,
    },
    brandSnapshot: {
      type: String,
      trim: true,
    },
    categorySnapshot: {
      type: String,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },
    unitType: {
      type: String,
      enum: ['g', 'ml', 'piece'],
      default: 'g',
    },
    calories: {
      type: Number,
      default: 0,
    },
    protein: {
      type: Number,
      default: 0,
    },
    carbs: {
      type: Number,
      default: 0,
    },
    fat: {
      type: Number,
      default: 0,
    },
  },
  {
    _id: false,
  }
);

const recipeSchema = new mongoose.Schema(
  {
    author: {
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
    preparation: {
      type: String,
      trim: true,
    },
    servings: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      max: 100,
    },
    visibility: {
      type: String,
      // `followers` remains accepted for recipes created by older clients.
      enum: ['private', 'public', 'following', 'followers'],
      default: 'private',
    },
    imageUrl: {
      type: String,
      trim: true,
    },
    imageThumbnailUrl: {
      type: String,
      trim: true,
    },
    imageFileId: {
      type: String,
      trim: true,
      select: false,
    },
    ingredients: [recipeIngredientSchema],
    totalCalories: {
      type: Number,
      default: 0,
    },
    totalProtein: {
      type: Number,
      default: 0,
    },
    totalCarbs: {
      type: Number,
      default: 0,
    },
    totalFat: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

recipeSchema.index({ author: 1 });
recipeSchema.index({ author: 1, createdAt: -1 });
recipeSchema.index({ visibility: 1, _id: -1 });
recipeSchema.index({ author: 1, visibility: 1, _id: -1 });
recipeSchema.index({ visibility: 1 });
recipeSchema.index({ name: 'text' });

module.exports = mongoose.model('Recipe', recipeSchema);
