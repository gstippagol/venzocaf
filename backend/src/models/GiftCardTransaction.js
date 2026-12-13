const mongoose = require('mongoose');

const giftCardTransactionSchema = new mongoose.Schema(
  {
    giftCard: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GiftCard',
      required: true,
    },
    type: {
      type: String,
      enum: ['ISSUED', 'REDEEMED', 'REFUNDED', 'MANUAL_ADJUSTMENT'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    balanceAfter: {
      type: Number,
      required: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('GiftCardTransaction', giftCardTransactionSchema);
