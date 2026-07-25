const express = require('express');
const {
  createRecipe,
  deleteRecipe,
  getRecipeById,
  getRecipes,
  getExploreRecipes,
  likeRecipe,
  unlikeRecipe,
  updateRecipe,
} = require('../controllers/recipe.controller');
const { protect } = require('../middleware/auth.middleware');
const { recipeImageUpload } = require('../middleware/recipeUpload.middleware');

const router = express.Router();

router.use(protect);

router.get('/', getRecipes);
router.get('/explore', getExploreRecipes);
router.post('/', recipeImageUpload.single('image'), createRecipe);
router.get('/:id', getRecipeById);
router.put('/:id', recipeImageUpload.single('image'), updateRecipe);
router.delete('/:id', deleteRecipe);
router.post('/:id/like', likeRecipe);
router.delete('/:id/like', unlikeRecipe);

module.exports = router;
