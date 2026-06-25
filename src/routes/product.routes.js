const express = require('express');
const {
  createProduct,
  getProductById,
  getProducts,
} = require('../controllers/product.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/', getProducts);
router.post('/', createProduct);
router.get('/:id', getProductById);

module.exports = router;
