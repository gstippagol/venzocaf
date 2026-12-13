const mongoose = require('mongoose');

const cafeSettingSchema = new mongoose.Schema(
  {
    cafeName: {
      type: String,
      default: 'VENZO CAFE',
    },
    tagline: {
      type: String,
      default: 'Pouring daily joy in every cup.',
    },
    phone: {
      type: String,
      default: '+91 98765 43210',
    },
    email: {
      type: String,
      default: 'contact@venzocafe.com',
    },
    address: {
      type: String,
      default: 'Plot 42, Heritage Boulevard, Coffee District, Metro City',
    },
    openingHours: {
      weekdays: { type: String, default: '08:00 AM – 11:00 PM' },
      weekends: { type: String, default: '08:00 AM – 11:30 PM' },
    },
    socialLinks: {
      instagram: { type: String, default: 'https://instagram.com/venzocafe' },
      facebook: { type: String, default: 'https://facebook.com/venzocafe' },
      twitter: { type: String, default: 'https://twitter.com/venzocafe' },
    },
    locationUrl: {
      type: String,
      default: 'https://maps.google.com',
    },
    bookingFeeDefault: {
      type: Number,
      default: 0, // In rupees (unpaid at booking, collected at cafe)
    },
    pointsPerRupee: {
      type: Number,
      default: 0.1, // 1 point for every ₹10
    },
    loyaltyTiers: {
      silver: { type: Number, default: 500 },
      gold: { type: Number, default: 1500 },
      platinum: { type: Number, default: 3000 },
    },
    recommendationStrategies: {
      popularity: { type: Boolean, default: true },
      timeOfDay: { type: Boolean, default: true },
      frequentlyBoughtTogether: { type: Boolean, default: true },
      categoryBased: { type: Boolean, default: true },
    },
    allowManualQRTableSelect: {
      type: Boolean,
      default: false,
    },
    emailServiceEnabled: {
      type: Boolean,
      default: true,
    },
    giftCardTaskConfig: {
      enabled: { type: Boolean, default: true },
      stages: {
        type: [Number],
        default: [200, 250, 350, 450, 600],
      },
      rewardAmount: { type: Number, default: 250 },
      rewardMinOrderAmount: { type: Number, default: 0 },
      rewardValidityDays: { type: Number, default: 30 },
      rewardExpiryDate: { type: Date, default: null },
      rewardValidityMonths: { type: Number, default: 12 },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('CafeSetting', cafeSettingSchema);
