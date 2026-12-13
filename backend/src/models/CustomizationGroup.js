const mongoose = require('mongoose');

const customizationOptionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  priceDelta: {
    type: Number,
    default: 0,
    min: 0,
  },
  isDefault: {
    type: Boolean,
    default: false,
  },
  isAvailable: {
    type: Boolean,
    default: true,
  },
});

const customizationGroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Group name is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    isRequired: {
      type: Boolean,
      default: false,
    },
    minSelect: {
      type: Number,
      default: 0,
    },
    maxSelect: {
      type: Number,
      default: 1, // 1 for single choice (like Size, Milk), >1 for multiple toppings
    },
    options: [customizationOptionSchema],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('CustomizationGroup', customizationGroupSchema);
