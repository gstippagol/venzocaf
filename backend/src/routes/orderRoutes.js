const express = require('express');
const router = express.Router();
const {
  createOrder,
  getMyOrders,
  getAllOrders,
  getOrder,
  updatePaymentStatus,
  cancelOrder,
} = require('../controllers/orderController');
const { protect, optionalAuth } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.post('/', optionalAuth, createOrder);
router.get('/my', protect, getMyOrders);
router.get('/:id', getOrder);

router.patch('/:id/cancel', protect, cancelOrder);

// Staff and Admin
router.get('/', protect, authorize('admin', 'staff'), getAllOrders);
router.patch('/:id/payment', protect, authorize('admin', 'staff'), updatePaymentStatus);

module.exports = router;
