const express = require('express');
const {
  calculateGoal,
  deleteAvatar,
  getProfileMe,
  updateAccount,
  updateAvatar,
  upsertBodyProfile,
  upsertNutritionGoal,
} = require('../controllers/profile.controller');
const { protect } = require('../middleware/auth.middleware');
const { recipeImageUpload } = require('../middleware/recipeUpload.middleware');

const router = express.Router();

router.use(protect);

router.get('/me', getProfileMe);
router.put('/account', updateAccount);
router.put('/avatar', recipeImageUpload.single('avatar'), updateAvatar);
router.delete('/avatar', deleteAvatar);
router.put('/body', upsertBodyProfile);
router.post('/goal/calculate', calculateGoal);
router.put('/goal', upsertNutritionGoal);

module.exports = router;
