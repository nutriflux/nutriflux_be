const mongoose = require('mongoose');

const nutritionGoalSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    dailyCalories: {
      type: Number,
      required: true,
      min: 800,
      max: 10000,
    },
    proteinGrams: {
      type: Number,
      required: true,
      min: 0,
      max: 1000,
    },
    carbsGrams: {
      type: Number,
      required: true,
      min: 0,
      max: 2000,
    },
    fatGrams: {
      type: Number,
      required: true,
      min: 0,
      max: 1000,
    },
    goalType: {
      type: String,
      enum: ['lose_weight', 'maintain_weight', 'gain_weight'],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('NutritionGoal', nutritionGoalSchema);
