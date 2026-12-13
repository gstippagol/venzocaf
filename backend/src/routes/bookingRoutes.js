const express = require('express');
const router = express.Router();
const {
  createBooking,
  getMyBookings,
  getAllBookings,
  cancelBooking,
  rescheduleBooking,
  updateBookingStatus,
  updateBookingFeePayment,
} = require('../controllers/bookingController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.post('/', protect, createBooking);
router.get('/my', protect, getMyBookings);
router.patch('/:id/cancel', protect, cancelBooking);
router.patch('/:id/reschedule', protect, rescheduleBooking);

// Admin & staff
router.get('/', protect, authorize('admin', 'staff'), getAllBookings);
router.patch('/:id/status', protect, authorize('admin', 'staff'), updateBookingStatus);
router.patch('/:id/fee-payment', protect, authorize('admin', 'staff'), updateBookingFeePayment);

module.exports = router;
