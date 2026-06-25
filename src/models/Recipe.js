const mongoose = require('mongoose');

const recipeIngredientSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodProduct',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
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
    },
    visibility: {
      type: String,
      enum: ['private', 'public', 'followers'],
      default: 'private',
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
recipeSchema.index({ visibility: 1 });
recipeSchema.index({ name: 'text' });

module.exports = mongoose.model('Recipe', recipeSchema);
