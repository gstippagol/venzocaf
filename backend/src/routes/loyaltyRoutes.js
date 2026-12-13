const express = require('express');
const router = express.Router();
const {
  getMyLoyalty,
  getAllLoyaltyAccounts,
  adjustLoyaltyPoints,
} = require('../controllers/loyaltyController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/my', protect, getMyLoyalty);
router.get('/all', protect, authorize('admin'), getAllLoyaltyAccounts);
router.post('/adjust', protect, authorize('admin'), adjustLoyaltyPoints);

module.exports = router;
