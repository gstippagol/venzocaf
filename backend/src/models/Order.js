const mongoose = require('mongoose');
const Counter = require('./Counter');

const orderItemSchema = new mongoose.Schema({
  menuItem: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MenuItem',
  },
  name: {
    type: String,
    required: true,
  },
  price: {
    type: Number,
    required: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: 1,
  },
  customization: [
    {
      groupName: String,
      optionName: String,
      priceDelta: {
        type: Number,
        default: 0,
      },
    },
  ],
  itemTotal: {
    type: Number,
    required: true,
  },
  instructions: {
    type: String,
    default: '',
  },
  itemKitchenStatus: {
    type: String,
    enum: ['PENDING', 'PREPARING', 'READY'],
    default: 'PENDING',
  },
});

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    customerName: {
      type: String,
      default: 'Guest Customer',
    },
    customerPhone: {
      type: String,
      default: '',
    },
    customerEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
    },
    orderType: {
      type: String,
      enum: ['Dine-In', 'Takeaway'],
      default: 'Dine-In',
    },
    table: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Table',
      default: null,
    },
    tableNumber: {
      type: String,
      default: 'Takeaway Counter',
    },
    items: [orderItemSchema],
    subtotal: {
      type: Number,
      required: true,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    offerApplied: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Offer',
      default: null,
    },
    taxAmount: {
      type: Number,
      default: 0,
    },
    finalAmount: {
      type: Number,
      required: true,
    },
    paymentMethod: {
      type: String,
      default: 'PAY AT COUNTER',
      immutable: true,
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PAID', 'REFUNDED'],
      default: 'UNPAID',
    },
    paymentCollectedAt: {
      type: Date,
    },
    paymentCollectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    counterPaymentMode: {
      type: String,
      enum: ['Cash', 'Card at Counter', 'UPI at Counter', 'None'],
      default: 'None',
    },
    kitchenStatus: {
      type: String,
      enum: ['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'],
      default: 'NEW',
    },
    kitchenAcceptedAt: {
      type: Date,
    },
    kitchenReadyAt: {
      type: Date,
    },
    kitchenServedAt: {
      type: Date,
    },
    estimatedPreparationMinutes: {
      type: Number,
      default: 15,
    },
    preparationDeadline: {
      type: Date,
    },
    loyaltyPointsEarned: {
      type: Number,
      default: 0,
    },
    loyaltyPointsRedeemed: {
      type: Number,
      default: 0,
    },
    giftCardCodeRedeemed: {
      type: String,
      default: '',
    },
    giftCardAmountRedeemed: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      default: '',
    },
    isInventoryDeducted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.pre('save', async function (next) {
  if (!this.orderNumber) {
    const counter = await Counter.findByIdAndUpdate(
      { _id: 'orderNumber' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const wrapped = ((counter.seq - 1) % 9999) + 1;
    this.orderNumber = wrapped < 10 ? `0${wrapped}` : String(wrapped);
  }
  next();
});

module.exports = mongoose.model('Order', orderSchema);
