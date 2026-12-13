const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    bookingNumber: {
      type: String,
      unique: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    guestName: {
      type: String,
      required: [true, 'Guest name is required'],
      trim: true,
    },
    guestEmail: {
      type: String,
      required: [true, 'Guest email is required'],
      trim: true,
      lowercase: true,
    },
    guestPhone: {
      type: String,
      required: [true, 'Guest phone is required'],
      trim: true,
    },
    table: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Table',
      required: [true, 'Table selection is required'],
    },
    bookingDate: {
      type: Date,
      required: [true, 'Booking date is required'],
    },
    timeSlot: {
      type: String,
      required: [true, 'Time slot is required'],
      enum: [
        '09:00 AM - 10:30 AM',
        '10:30 AM - 12:00 PM',
        '12:00 PM - 01:30 PM',
        '01:30 PM - 03:00 PM',
        '03:00 PM - 04:30 PM',
        '04:30 PM - 06:00 PM',
        '06:00 PM - 07:30 PM',
        '07:30 PM - 09:00 PM',
        '09:00 PM - 10:30 PM',
      ],
    },
    guestCount: {
      type: Number,
      required: [true, 'Guest count is required'],
      min: 1,
      max: 100,
    },
    specialRequests: {
      type: String,
      default: '',
    },
    bookingFee: {
      type: Number,
      default: 0,
    },
    feePaymentStatus: {
      type: String,
      enum: ['UNPAID', 'PAID', 'REFUNDED'],
      default: 'UNPAID',
    },
    feeCollectedAt: {
      type: Date,
    },
    feeCollectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Cancelled', 'Completed', 'No Show'],
      default: 'Confirmed',
    },
    cancellationReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.pre('save', function (next) {
  if (!this.bookingNumber) {
    const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.bookingNumber = `VB-${dateStr}-${rand}`;
  }
  next();
});

module.exports = mongoose.model('Booking', bookingSchema);
