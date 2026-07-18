const express = require('express');
const {
  addRecipeToCollection,
  createCollection,
  deleteCollection,
  getCollectionById,
  getCollections,
  removeRecipeFromCollection,
  updateCollection,
} = require('../controllers/collection.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.post('/', createCollection);
router.get('/', getCollections);
router.get('/:id', getCollectionById);
router.put('/:id', updateCollection);
router.post('/:id/recipes/:recipeId', addRecipeToCollection);
router.delete('/:id/recipes/:recipeId', removeRecipeFromCollection);
router.delete('/:id', deleteCollection);

module.exports = router;
