const express = require('express');
const {
  followUser,
  getFollowers,
  getFollowing,
  searchUsers,
  unfollowUser,
} = require('../controllers/social.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/users', searchUsers);
router.post('/follow/:userId', followUser);
router.delete('/follow/:userId', unfollowUser);
router.get('/following', getFollowing);
router.get('/followers', getFollowers);

module.exports = router;
