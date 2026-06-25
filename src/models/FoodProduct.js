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
    source: {
      type: String,
      enum: ['external', 'manual'],
      default: 'manual',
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

module.exports = mongoose.model('FoodProduct', foodProductSchema);
