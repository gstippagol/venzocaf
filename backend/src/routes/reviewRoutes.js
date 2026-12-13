const express = require('express');
const router = express.Router();
const {
  getReviews,
  submitReview,
  moderateReview,
} = require('../controllers/reviewController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/', getReviews);
router.post('/', protect, submitReview);
router.patch('/:id/moderate', protect, authorize('admin'), moderateReview);

module.exports = router;
