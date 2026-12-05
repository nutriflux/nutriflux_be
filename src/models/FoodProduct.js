const mongoose = require('mongoose');

const foodProductSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    barcode: {
      type: String,
      trim: true,
    },
    brand: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
    },
    aliases: {
      type: [String],
      default: [],
    },
    searchTerms: {
      type: String,
      default: '',
    },
    imageUrl: {
      type: String,
      trim: true,
    },
    caloriesPer100: {
      type: Number,
      required: true,
    },
    proteinPer100: {
      type: Number,
      required: true,
    },
    carbsPer100: {
      type: Number,
      required: true,
    },
    fatPer100: {
      type: Number,
      required: true,
    },
    unitType: {
      type: String,
      enum: ['g', 'ml', 'piece'],
      default: 'g',
    },
    nutritionBasisChecked: Boolean,
    source: {
      type: String,
      enum: ['external', 'manual', 'curated'],
      default: 'manual',
    },
    externalSource: {
      type: String,
      enum: ['nutriflux', 'open_food_facts', 'usda'],
    },
    externalId: {
      type: String,
      trim: true,
    },
    popularityScore: {
      type: Number,
      default: 0,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

foodProductSchema.index({ name: 'text' });
foodProductSchema.index({ createdBy: 1 });
foodProductSchema.index({ isPublic: 1, source: 1 });
foodProductSchema.index({ isPublic: 1, popularityScore: -1, name: 1 });
foodProductSchema.index(
  { externalSource: 1, externalId: 1 },
  {
    unique: true,
    partialFilterExpression: { externalId: { $type: 'string' } },
  }
);

module.exports = mongoose.model('FoodProduct', foodProductSchema);
