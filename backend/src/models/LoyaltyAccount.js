const mongoose = require('mongoose');

const loyaltyAccountSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    pointsBalance: {
      type: Number,
      default: 0,
      min: [0, 'Points balance cannot be negative'],
    },
    lifetimePointsEarned: {
      type: Number,
      default: 0,
    },
    tier: {
      type: String,
      enum: ['Bronze', 'Silver', 'Gold', 'Platinum'],
      default: 'Bronze',
    },
    tierUpdatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Method to recalculate tier based on lifetime points
loyaltyAccountSchema.methods.updateTier = function (thresholds) {
  const silverThreshold = thresholds?.silver || 500;
  const goldThreshold = thresholds?.gold || 1500;
  const platinumThreshold = thresholds?.platinum || 3000;

  if (this.lifetimePointsEarned >= platinumThreshold) {
    this.tier = 'Platinum';
  } else if (this.lifetimePointsEarned >= goldThreshold) {
    this.tier = 'Gold';
  } else if (this.lifetimePointsEarned >= silverThreshold) {
    this.tier = 'Silver';
  } else {
    this.tier = 'Bronze';
  }
  this.tierUpdatedAt = new Date();
};

module.exports = mongoose.model('LoyaltyAccount', loyaltyAccountSchema);
