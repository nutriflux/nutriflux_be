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
      min: 100,
      max: 250,
    },
    weightKg: {
      type: Number,
      required: true,
      min: 30,
      max: 350,
    },
    targetWeightKg: {
      type: Number,
      min: 30,
      max: 350,
    },
    age: {
      type: Number,
      required: true,
      min: 13,
      max: 120,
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
      min: 0.1,
      max: 1,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('BodyProfile', bodyProfileSchema);
