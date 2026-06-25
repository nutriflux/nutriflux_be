const express = require('express');
const {
  calculateGoal,
  getProfileMe,
  upsertBodyProfile,
  upsertNutritionGoal,
} = require('../controllers/profile.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/me', getProfileMe);
router.put('/body', upsertBodyProfile);
router.post('/goal/calculate', calculateGoal);
router.put('/goal', upsertNutritionGoal);

module.exports = router;
