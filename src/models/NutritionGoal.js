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
    },
    proteinGrams: {
      type: Number,
      required: true,
    },
    carbsGrams: {
      type: Number,
      required: true,
    },
    fatGrams: {
      type: Number,
      required: true,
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
