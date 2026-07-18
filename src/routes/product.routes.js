const express = require('express');
const {
  createProduct,
  getProductByBarcode,
  getProductById,
  getProducts,
  getPopularProducts,
  searchProducts,
} = require('../controllers/product.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/', getProducts);
router.post('/', createProduct);
router.get('/popular', getPopularProducts);
router.get('/search', searchProducts);
router.get('/barcode/:barcode', getProductByBarcode);
router.get('/:id', getProductById);

module.exports = router;
