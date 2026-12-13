const Booking = require('../models/Booking');
const Table = require('../models/Table');
const CafeSetting = require('../models/CafeSetting');
const Notification = require('../models/Notification');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');

// @desc    Create table reservation
// @route   POST /api/bookings
// @access  Public (Optional auth for customers)
exports.createBooking = async (req, res, next) => {
  try {
    if (req.user?.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin accounts cannot book tables as a customer. Use Table Reservations in the Admin Panel.',
      });
    }

    const {
      guestName,
      guestEmail,
      guestPhone,
      tableId,
      bookingDate,
      timeSlot,
      guestCount,
      specialRequests,
    } = req.body;

    if (!guestName || !guestEmail || !guestPhone || !tableId || !bookingDate || !timeSlot || !guestCount) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required reservation fields',
      });
    }

    const table = await Table.findById(tableId);
    if (!table || !table.isActive) {
      return res.status(404).json({ success: false, message: 'Selected table not found or unavailable' });
    }

    if (table.status === 'Maintenance') {
      return res.status(400).json({
        success: false,
        message: `Table ${table.tableNumber} is currently under maintenance. Please select another table.`,
      });
    }

    // Check table capacity
    if (Number(guestCount) > table.capacity) {
      return res.status(400).json({
        success: false,
        message: `Selected table seats a maximum of ${table.capacity} guests. Please select a larger table.`,
      });
    }

    // Check remaining seats for this table, date, and timeSlot
    const targetDate = new Date(bookingDate);
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const existingBookings = await Booking.find({
      table: tableId,
      bookingDate: { $gte: startOfDay, $lte: endOfDay },
      timeSlot,
      status: { $in: ['Pending', 'Confirmed'] },
    }).select('guestCount');

    const alreadyBookedSeats = existingBookings.reduce((sum, b) => sum + (b.guestCount || 0), 0);
    const remainingSeats = Math.max(0, table.capacity - alreadyBookedSeats);

    if (remainingSeats <= 0) {
      return res.status(400).json({
        success: false,
        message: `Table ${table.tableNumber} is already fully booked for ${timeSlot} on this date. Please choose another slot or table.`,
      });
    }

    if (Number(guestCount) > remainingSeats) {
      return res.status(400).json({
        success: false,
        message: `Only ${remainingSeats} seat(s) left at Table ${table.tableNumber} for ${timeSlot} (${alreadyBookedSeats} of ${table.capacity} seats already booked by others).`,
      });
    }

    // Get default booking fee from settings
    const settings = await CafeSetting.findOne();
    const bookingFee = settings?.bookingFeeDefault || 0;

    const booking = await Booking.create({
      customer: req.user ? req.user._id : null,
      guestName,
      guestEmail,
      guestPhone,
      table: tableId,
      bookingDate: new Date(bookingDate),
      timeSlot,
      guestCount,
      specialRequests: specialRequests || '',
      bookingFee,
      feePaymentStatus: 'UNPAID', // collected at cafe
      status: 'Confirmed',
    });

    // Populate table details
    const populated = await Booking.findById(booking._id).populate('table');

    // Notify staff & admin
    await Notification.create({
      roleTarget: 'staff',
      title: 'New Table Reservation',
      message: `Table ${table.tableNumber} booked by ${guestName} for ${timeSlot} on ${new Date(bookingDate).toLocaleDateString()}.`,
      type: 'BOOKING',
      link: '/admin/reservations',
    });

    emitEvent('newBooking', populated);

    res.status(201).json({
      success: true,
      message: 'Table reservation confirmed successfully! Booking fee will be payable at cafe reception.',
      booking: populated,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get customer bookings
// @route   GET /api/bookings/my
// @access  Private
exports.getMyBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({
      $or: [{ customer: req.user._id }, { guestEmail: req.user.email }],
    })
      .populate('table')
      .sort({ bookingDate: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all bookings (Admin/Staff)
// @route   GET /api/bookings
// @access  Private/Staff/Admin
exports.getAllBookings = async (req, res, next) => {
  try {
    const { status, date, timeSlot } = req.query;
    let query = {};

    if (status) query.status = status;
    if (timeSlot) query.timeSlot = timeSlot;
    if (date) {
      const d = new Date(date);
      const startOfDay = new Date(d.setHours(0, 0, 0, 0));
      const endOfDay = new Date(d.setHours(23, 59, 59, 999));
      query.bookingDate = { $gte: startOfDay, $lte: endOfDay };
    }

    const bookings = await Booking.find(query)
      .populate('table')
      .populate('customer', 'fullName email mobileNumber')
      .sort({ bookingDate: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Cancel booking (Customer or Admin)
// @route   PATCH /api/bookings/:id/cancel
// @access  Private
exports.cancelBooking = async (req, res, next) => {
  try {
    const { cancellationReason } = req.body;
    const booking = await Booking.findById(req.params.id).populate('table');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Reservation not found' });
    }

    // If customer, verify ownership
    if (req.user.role === 'customer') {
      const isOwner =
        (booking.customer && booking.customer.toString() === req.user._id.toString()) ||
        booking.guestEmail.toLowerCase() === req.user.email.toLowerCase();
      if (!isOwner) {
        return res.status(403).json({ success: false, message: 'Not authorized to cancel this booking' });
      }
    }

    if (booking.status === 'Completed' || booking.status === 'Cancelled') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a reservation that is already ${booking.status}`,
      });
    }

    booking.status = 'Cancelled';
    booking.cancellationReason = cancellationReason || 'Cancelled by user';
    await booking.save();

    await logAudit(req, 'CANCEL', 'Booking', { bookingId: booking._id, bookingNumber: booking.bookingNumber });

    emitEvent('bookingCancelled', { bookingId: booking._id, tableId: booking.table?._id });

    res.status(200).json({
      success: true,
      message: 'Reservation cancelled successfully',
      booking,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Reschedule booking date/timeSlot (Customer or Admin)
// @route   PATCH /api/bookings/:id/reschedule
// @access  Private
exports.rescheduleBooking = async (req, res, next) => {
  try {
    const { bookingDate, timeSlot, guestCount } = req.body;
    if (!bookingDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both a new reservation date and time slot',
      });
    }

    const booking = await Booking.findById(req.params.id).populate('table');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Reservation not found' });
    }

    if (req.user.role === 'customer') {
      const isOwner =
        (booking.customer && booking.customer.toString() === req.user._id.toString()) ||
        booking.guestEmail.toLowerCase() === req.user.email.toLowerCase();
      if (!isOwner) {
        return res.status(403).json({ success: false, message: 'Not authorized to update this booking' });
      }
    }

    if (['Cancelled', 'Completed', 'No Show'].includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot update a reservation that is ${booking.status}`,
      });
    }

    const table = booking.table;
    if (!table || !table.isActive || table.status === 'Maintenance') {
      return res.status(400).json({
        success: false,
        message: 'This table is currently unavailable for rescheduling',
      });
    }

    const requestedGuests = Number(guestCount) || booking.guestCount;
    if (requestedGuests > table.capacity) {
      return res.status(400).json({
        success: false,
        message: `Table ${table.tableNumber} seats a maximum of ${table.capacity} guests.`,
      });
    }

    const d = new Date(bookingDate);
    const startOfDay = new Date(d);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(d);
    endOfDay.setHours(23, 59, 59, 999);

    const conflictingBookings = await Booking.find({
      _id: { $ne: booking._id },
      table: table._id,
      bookingDate: { $gte: startOfDay, $lte: endOfDay },
      timeSlot,
      status: { $in: ['Pending', 'Confirmed'] },
    }).select('guestCount');

    const alreadyBookedSeats = conflictingBookings.reduce((sum, b) => sum + (b.guestCount || 0), 0);
    const remainingSeats = Math.max(0, table.capacity - alreadyBookedSeats);

    if (requestedGuests > remainingSeats) {
      return res.status(400).json({
        success: false,
        message:
          remainingSeats <= 0
            ? `Table ${table.tableNumber} is fully booked for ${timeSlot} on this date.`
            : `Only ${remainingSeats} seat(s) left at Table ${table.tableNumber} for ${timeSlot}.`,
      });
    }

    booking.bookingDate = new Date(bookingDate);
    booking.timeSlot = timeSlot;
    booking.guestCount = requestedGuests;
    await booking.save();

    await logAudit(req, 'RESCHEDULE', 'Booking', {
      bookingId: booking._id,
      bookingNumber: booking.bookingNumber,
      bookingDate,
      timeSlot,
    });

    emitEvent('bookingUpdated', { bookingId: booking._id, tableId: table._id });

    res.status(200).json({
      success: true,
      message: 'Reservation date & time updated successfully!',
      booking,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update booking status (Confirmed, Completed, No Show)
// @route   PATCH /api/bookings/:id/status
// @access  Private/Staff/Admin
exports.updateBookingStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const booking = await Booking.findById(req.params.id).populate('table');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Reservation not found' });
    }

    booking.status = status;
    await booking.save();

    // If completed or confirmed, update table status if needed
    if (status === 'Completed' && booking.table) {
      await Table.findByIdAndUpdate(booking.table._id, { status: 'Available' });
    }

    res.status(200).json({
      success: true,
      message: `Reservation status updated to ${status}`,
      booking,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update booking fee collection at cafe counter
// @route   PATCH /api/bookings/:id/fee-payment
// @access  Private/Staff/Admin
exports.updateBookingFeePayment = async (req, res, next) => {
  try {
    const { feePaymentStatus } = req.body;
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Reservation not found' });
    }

    booking.feePaymentStatus = feePaymentStatus;
    if (feePaymentStatus === 'PAID') {
      booking.feeCollectedAt = new Date();
      booking.feeCollectedBy = req.user._id;
    }
    await booking.save();

    await logAudit(req, 'UPDATE_FEE_PAYMENT', 'Booking', {
      bookingNumber: booking.bookingNumber,
      status: feePaymentStatus,
      collectedBy: req.user.email,
    });

    res.status(200).json({
      success: true,
      message: `Booking fee recorded as ${feePaymentStatus}`,
      booking,
    });
  } catch (err) {
    next(err);
  }
};
