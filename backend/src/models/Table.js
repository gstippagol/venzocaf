const mongoose = require('mongoose');
const crypto = require('crypto');

const tableSchema = new mongoose.Schema(
  {
    tableNumber: {
      type: String,
      required: [true, 'Table number is required'],
      unique: true,
      trim: true,
    },
    capacity: {
      type: Number,
      required: [true, 'Seating capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [100, 'Capacity cannot exceed 100'],
    },
    location: {
      type: String,
      enum: ['Main Hall', 'Window View', 'Balcony Garden', 'Private Lounge', 'Espresso Bar', 'Birthday Hall'],
      default: 'Main Hall',
    },
    status: {
      type: String,
      enum: ['Available', 'Occupied', 'Reserved', 'Maintenance'],
      default: 'Available',
    },
    qrCodeToken: {
      type: String,
      unique: true,
      index: true,
    },
    qrCodeDataUrl: {
      type: String,
    },
    qrUsageCount: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

tableSchema.pre('save', function (next) {
  if (!this.qrCodeToken) {
    this.qrCodeToken = 'vnz_' + crypto.randomBytes(12).toString('hex');
  }
  next();
});

module.exports = mongoose.model('Table', tableSchema);
