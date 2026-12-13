const mongoose = require('mongoose');

const offerSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    discountType: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED'],
      default: 'PERCENTAGE',
    },
    discountValue: {
      type: Number,
      required: true,
      min: 1,
    },
    minOrderValue: {
      type: Number,
      default: 0,
    },
    maxDiscountAmount: {
      type: Number,
      default: 500,
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
    },
    isHappyHour: {
      type: Boolean,
      default: false,
    },
    dailyStartTime: {
      type: String, // "14:00"
      default: null,
    },
    dailyEndTime: {
      type: String, // "17:00"
      default: null,
    },
    applicableCategories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
      },
    ],
    applicableItems: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MenuItem',
      },
    ],
    usageLimit: {
      type: Number,
      default: 1000,
    },
    usageCount: {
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

// Helper method to check if happy hour is currently active
offerSchema.methods.isCurrentlyActive = function () {
  const now = new Date();
  if (!this.isActive) return false;
  if (this.startDate && now < new Date(this.startDate)) return false;
  if (this.endDate && now > new Date(this.endDate)) return false;

  if (this.isHappyHour && this.dailyStartTime && this.dailyEndTime) {
    const currentHours = now.getHours();
    const currentMinutes = now.getMinutes();
    const currentTimeStr = `${String(currentHours).padStart(2, '0')}:${String(currentMinutes).padStart(2, '0')}`;
    if (currentTimeStr < this.dailyStartTime || currentTimeStr > this.dailyEndTime) {
      return false;
    }
  }

  return true;
};

module.exports = mongoose.model('Offer', offerSchema);
