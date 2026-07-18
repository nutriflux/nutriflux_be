const express = require('express');
const {
  addLogItem,
  getLog,
  getProgress,
  getTodayLog,
  removeLogItem,
  replaceMealItems,
} = require('../controllers/log.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/today', getTodayLog);
router.get('/progress', getProgress);
router.get('/', getLog);
router.put('/meals/:mealType', replaceMealItems);
router.post('/items', addLogItem);
router.delete('/items/:itemId', removeLogItem);

module.exports = router;
