const express = require('express');
const {
  addLogItem,
  getLog,
  getProgress,
  getTodayLog,
  removeLogItem,
} = require('../controllers/log.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/today', getTodayLog);
router.get('/progress', getProgress);
router.get('/', getLog);
router.post('/items', addLogItem);
router.delete('/items/:itemId', removeLogItem);

module.exports = router;
