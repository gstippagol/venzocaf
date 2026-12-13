const mongoose = require('mongoose');

const ingredientSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Ingredient name is required'],
      unique: true,
      trim: true,
    },
    unit: {
      type: String,
      required: true,
      enum: ['g', 'ml', 'pcs', 'kg', 'liters', 'slices'],
      default: 'g',
    },
    currentStock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    minStockAlert: {
      type: Number,
      required: true,
      default: 10,
    },
    costPerUnit: {
      type: Number,
      default: 0,
    },
    supplier: {
      type: String,
      default: 'Venzo Direct Roastery / Dairy',
    },
    lastRestockedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Ingredient', ingredientSchema);
