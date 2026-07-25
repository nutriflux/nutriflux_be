const express = require('express');
const {
  followUser,
  getFollowers,
  getFollowing,
  getUserProfile,
  getUserRecipes,
  searchUsers,
  unfollowUser,
} = require('../controllers/social.controller');
const { protect } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/users', searchUsers);
router.get('/users/:userId', getUserProfile);
router.get('/users/:userId/recipes', getUserRecipes);
router.post('/follow/:userId', followUser);
router.delete('/follow/:userId', unfollowUser);
router.get('/following', getFollowing);
router.get('/followers', getFollowers);

module.exports = router;
