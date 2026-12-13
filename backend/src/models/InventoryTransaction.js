const mongoose = require('mongoose');

const inventoryTransactionSchema = new mongoose.Schema(
  {
    ingredient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
    },
    type: {
      type: String,
      enum: ['PURCHASE', 'USAGE_ORDER', 'WASTAGE', 'ADJUSTMENT', 'RETURN_CANCEL'],
      required: true,
    },
    quantityDelta: {
      type: Number,
      required: true,
    },
    balanceAfter: {
      type: Number,
      required: true,
    },
    unit: {
      type: String,
      default: 'g',
    },
    reason: {
      type: String,
      default: '',
    },
    referenceOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('InventoryTransaction', inventoryTransactionSchema);
