const express = require('express');
const {
  login,
  previewNutritionPlan,
  register,
} = require('../controllers/auth.controller');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/plan/preview', previewNutritionPlan);

module.exports = router;
