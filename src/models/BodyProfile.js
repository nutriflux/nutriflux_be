const mongoose = require('mongoose');

const bodyProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    heightCm: {
      type: Number,
      required: true,
    },
    weightKg: {
      type: Number,
      required: true,
    },
    targetWeightKg: {
      type: Number,
    },
    age: {
      type: Number,
      required: true,
    },
    gender: {
      type: String,
      enum: ['male', 'female'],
      required: true,
    },
    activityLevel: {
      type: String,
      enum: ['sedentary', 'light', 'moderate', 'active', 'very_active'],
      required: true,
    },
    goalType: {
      type: String,
      enum: ['lose_weight', 'maintain_weight', 'gain_weight'],
      required: true,
    },
    weeklyWeightChangeKg: {
      type: Number,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('BodyProfile', bodyProfileSchema);
