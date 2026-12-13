const mongoose = require('mongoose');

const completedStageSchema = new mongoose.Schema(
  {
    stage: { type: Number, required: true },
    targetAmount: { type: Number, required: true },
    billAmount: { type: Number, required: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    orderNumber: { type: String, default: '' },
    completedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const giftCardTaskProgressSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Customer email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    customerName: {
      type: String,
      default: 'Customer',
      trim: true,
    },
    currentStage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    completedStages: [completedStageSchema],
    rewardIssued: {
      type: Boolean,
      default: false,
    },
    rewardGiftCard: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GiftCard',
      default: null,
    },
    rewardCode: {
      type: String,
      default: '',
    },
    cycleCount: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('GiftCardTaskProgress', giftCardTaskProgressSchema);
