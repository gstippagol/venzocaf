const express = require('express');
const router = express.Router();
const {
  getAIRecommendations,
  updateStrategies,
  getCafeSalesPredictions,
} = require('../controllers/recommendationController');
const { protect, optionalAuth } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/', optionalAuth, getAIRecommendations);
router.get('/insights', protect, authorize('admin', 'staff'), getCafeSalesPredictions);
router.put('/strategies', protect, authorize('admin'), updateStrategies);

module.exports = router;
