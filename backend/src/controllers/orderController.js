const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');
const Table = require('../models/Table');
const Offer = require('../models/Offer');
const OfferRedemption = require('../models/OfferRedemption');
const LoyaltyAccount = require('../models/LoyaltyAccount');
const LoyaltyTransaction = require('../models/LoyaltyTransaction');
const GiftCard = require('../models/GiftCard');
const GiftCardTransaction = require('../models/GiftCardTransaction');
const Notification = require('../models/Notification');
const User = require('../models/User');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');
const { deductOrderIngredients, restoreOrderIngredients } = require('../services/inventoryService');
const { awardLoyaltyPoints, reverseLoyaltyPoints } = require('../services/loyaltyService');
const { processOrderForGiftCardTask } = require('../services/giftCardTaskService');

// @desc    Create new order (QR Dine-In or Takeaway)
// @route   POST /api/orders
// @access  Public (Guest or Customer)
exports.createOrder = async (req, res, next) => {
  try {
    const {
      orderType, // 'Dine-In' or 'Takeaway'
      tableToken, // For QR scan verification
      tableId, // Used when Admin/Staff takes a Dine-In order at the counter
      customerName,
      customerPhone,
      customerEmail,
      items,
      offerCode,
      redeemLoyaltyPoints,
      giftCardCode,
      notes,
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cart cannot be empty. Please add items to place an order.',
      });
    }

    const resolvedCustomerEmail = (customerEmail || (req.user ? req.user.email : '') || '').trim().toLowerCase();
    if (!resolvedCustomerEmail || !/^\S+@\S+\.\S+$/.test(resolvedCustomerEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address to place your order.',
      });
    }

    let verifiedTable = null;
    let tableNumberStr = 'Takeaway Counter';

    if (orderType === 'Dine-In') {
      if (tableId && req.user && ['admin', 'staff'].includes(req.user.role)) {
        verifiedTable = await Table.findOne({ _id: tableId, isActive: true });
      } else if (tableToken) {
        verifiedTable = await Table.findOne({ qrCodeToken: tableToken, isActive: true });
      } else {
        return res.status(400).json({
          success: false,
          message: 'Table verification token is required for Dine-In orders. Please scan the QR code on your table.',
        });
      }

      if (!verifiedTable) {
        return res.status(400).json({
          success: false,
          message: 'Invalid or inactive table. Please scan a valid table QR or select an active table.',
        });
      }
      tableNumberStr = `Table ${verifiedTable.tableNumber}`;

      // Update table status to Occupied
      verifiedTable.status = 'Occupied';
      await verifiedTable.save();
      emitEvent('tableStatusUpdated', {
        tableId: verifiedTable._id,
        tableNumber: verifiedTable.tableNumber,
        status: 'Occupied',
      });
    }

    // Validate each item and calculate verified subtotal
    let calculatedSubtotal = 0;
    let validatedItems = [];
    let maxPrepTime = 10;

    for (const item of items) {
      const dbItem = await MenuItem.findById(item.menuItemId || item._id).populate('customizationGroups');
      if (!dbItem) {
        return res.status(400).json({
          success: false,
          message: `Item not found: ${item.name || 'Unknown Item'}`,
        });
      }

      if (!dbItem.isAvailable) {
        return res.status(400).json({
          success: false,
          message: `'${dbItem.name}' is currently unavailable. Please remove it from your cart.`,
        });
      }

      // Base price
      let unitPrice = dbItem.price;

      // Calculate customization options price delta
      let validatedCustomizations = [];
      if (item.customization && Array.isArray(item.customization)) {
        item.customization.forEach((cust) => {
          const delta = Number(cust.priceDelta) || 0;
          unitPrice += delta;
          validatedCustomizations.push({
            groupName: cust.groupName,
            optionName: cust.optionName,
            priceDelta: delta,
          });
        });
      }

      const quantity = Math.max(1, Number(item.quantity) || 1);
      const itemTotal = unitPrice * quantity;
      calculatedSubtotal += itemTotal;

      if (dbItem.preparationTime && dbItem.preparationTime > maxPrepTime) {
        maxPrepTime = dbItem.preparationTime;
      }

      validatedItems.push({
        menuItem: dbItem._id,
        name: dbItem.name,
        price: unitPrice,
        quantity,
        customization: validatedCustomizations,
        itemTotal,
        instructions: item.instructions || '',
        itemKitchenStatus: 'PENDING',
      });
    }

    // 1. Check & apply promotional offer / happy hours
    let discountAmount = 0;
    let appliedOffer = null;

    if (offerCode) {
      const offer = await Offer.findOne({ code: offerCode.toUpperCase() });
      if (offer && offer.isCurrentlyActive()) {
        if (calculatedSubtotal >= offer.minOrderValue) {
          if (offer.discountType === 'PERCENTAGE') {
            const rawDiscount = (calculatedSubtotal * offer.discountValue) / 100;
            discountAmount = Math.min(rawDiscount, offer.maxDiscountAmount || 500);
          } else {
            discountAmount = Math.min(offer.discountValue, calculatedSubtotal);
          }
          appliedOffer = offer;
          offer.usageCount += 1;
          await offer.save();
        }
      }
    }

    // 2. Check loyalty points redemption
    let loyaltyPointsRedeemed = 0;
    let loyaltyDiscount = 0;
    if (req.user && redeemLoyaltyPoints && Number(redeemLoyaltyPoints) > 0) {
      const loyaltyAccount = await LoyaltyAccount.findOne({ user: req.user._id });
      if (loyaltyAccount && loyaltyAccount.pointsBalance >= Number(redeemLoyaltyPoints)) {
        // 1 point = ₹1 discount, up to 50% of remaining total
        const maxRedeemable = Math.min(
          loyaltyAccount.pointsBalance,
          Number(redeemLoyaltyPoints),
          Math.floor((calculatedSubtotal - discountAmount) * 0.5)
        );

        if (maxRedeemable > 0) {
          loyaltyPointsRedeemed = maxRedeemable;
          loyaltyDiscount = maxRedeemable;
          discountAmount += loyaltyDiscount;

          // Deduct points
          loyaltyAccount.pointsBalance -= maxRedeemable;
          await loyaltyAccount.save();

          await LoyaltyTransaction.create({
            loyaltyAccount: loyaltyAccount._id,
            user: req.user._id,
            type: 'REDEEMED',
            points: -maxRedeemable,
            balanceAfter: loyaltyAccount.pointsBalance,
            description: `Redeemed ${maxRedeemable} points on order`,
          });
        }
      }
    }

    // 3. Check gift card redemption (requires logged-in account to claim reward)
    let giftCardAmountRedeemed = 0;
    let validatedGiftCard = null;
    if (giftCardCode) {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Please sign in with your account to claim or redeem a gift card reward.',
        });
      }

      validatedGiftCard = await GiftCard.findOne({
        code: giftCardCode.trim().toUpperCase(),
        isActive: true,
      });

      if (!validatedGiftCard) {
        return res.status(404).json({
          success: false,
          message: 'Invalid or deactivated gift card code.',
        });
      }

      if (new Date() > new Date(validatedGiftCard.expiryDate)) {
        return res.status(400).json({
          success: false,
          message: `Gift card ${validatedGiftCard.code} has expired and can no longer be used.`,
        });
      }

      if (validatedGiftCard.balance <= 0) {
        return res.status(400).json({
          success: false,
          message: `Gift card ${validatedGiftCard.code} has zero remaining balance.`,
        });
      }

      if (validatedGiftCard.balance > 0) {
        const minOrderRequired = validatedGiftCard.minOrderAmount || 0;
        if (minOrderRequired > 0 && calculatedSubtotal < minOrderRequired) {
          return res.status(400).json({
            success: false,
            message: `Gift card ${validatedGiftCard.code} requires a minimum order of ₹${minOrderRequired} (current order is ₹${calculatedSubtotal}).`,
          });
        }

        const remainingToPay = calculatedSubtotal - discountAmount;
        giftCardAmountRedeemed = Math.min(validatedGiftCard.balance, remainingToPay);
        discountAmount += giftCardAmountRedeemed;

        validatedGiftCard.balance -= giftCardAmountRedeemed;
        await validatedGiftCard.save();

        await GiftCardTransaction.create({
          giftCard: validatedGiftCard._id,
          type: 'REDEEMED',
          amount: giftCardAmountRedeemed,
          balanceAfter: validatedGiftCard.balance,
          notes: 'Redeemed during order checkout',
          processedBy: req.user ? req.user._id : null,
        });
      }
    }

    const finalAmount = Math.max(0, calculatedSubtotal - discountAmount);

    // Preparation deadline: now + estimated minutes
    const preparationDeadline = new Date(Date.now() + maxPrepTime * 60 * 1000);

    let orderCustomerId = req.user && req.user.role === 'customer' ? req.user._id : null;
    if (!orderCustomerId && resolvedCustomerEmail) {
      const matchedCustomer = await User.findOne({ email: resolvedCustomerEmail }).select('_id');
      if (matchedCustomer) orderCustomerId = matchedCustomer._id;
    }

    const order = await Order.create({
      customer: orderCustomerId,
      customerName: customerName || (req.user ? req.user.fullName : 'Guest Customer'),
      customerPhone: customerPhone || (req.user ? req.user.mobileNumber : ''),
      customerEmail: resolvedCustomerEmail,
      orderType,
      table: verifiedTable ? verifiedTable._id : null,
      tableNumber: tableNumberStr,
      items: validatedItems,
      subtotal: calculatedSubtotal,
      discountAmount,
      offerApplied: appliedOffer ? appliedOffer._id : null,
      taxAmount: 0,
      finalAmount,
      paymentMethod: 'PAY AT COUNTER',
      paymentStatus: 'UNPAID',
      kitchenStatus: 'NEW',
      estimatedPreparationMinutes: maxPrepTime,
      preparationDeadline,
      loyaltyPointsRedeemed,
      giftCardCodeRedeemed: validatedGiftCard ? validatedGiftCard.code : '',
      giftCardAmountRedeemed,
      notes: notes || '',
    });

    if (appliedOffer) {
      await OfferRedemption.create({
        offer: appliedOffer._id,
        user: req.user ? req.user._id : null,
        order: order._id,
        discountAmount,
      });
    }

    // Automatically trigger ingredient stock deduction
    await deductOrderIngredients(order, req.user);

    // Notify staff & kitchen in real-time
    await Notification.create({
      roleTarget: 'staff',
      title: `New Order #${order.orderNumber}`,
      message: `${orderType} order for ${tableNumberStr}: ${order.items.length} item(s) totalling ₹${order.finalAmount}. Payment due at counter.`,
      type: 'ORDER',
      link: '/admin/orders',
    });

    emitEvent('newOrder', order, 'kitchen');
    emitEvent('newOrder', order, 'staff');

    res.status(201).json({
      success: true,
      message: 'Order placed successfully! Please pay at the counter.',
      order,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get customer order history
// @route   GET /api/orders/my
// @access  Private
exports.getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({
      $or: [
        { customer: req.user._id },
        { customerEmail: req.user.email.toLowerCase() },
      ],
    })
      .populate('items.menuItem')
      .populate('offerApplied')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all orders (Admin/Staff)
// @route   GET /api/orders
// @access  Private/Staff/Admin
exports.getAllOrders = async (req, res, next) => {
  try {
    const { kitchenStatus, paymentStatus, orderType, search, date } = req.query;
    let query = {};

    if (kitchenStatus) query.kitchenStatus = kitchenStatus;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (orderType) query.orderType = orderType;
    if (search) {
      query.$or = [
        { orderNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { tableNumber: { $regex: search, $options: 'i' } },
      ];
    }
    if (date) {
      const d = new Date(date);
      const startOfDay = new Date(d.setHours(0, 0, 0, 0));
      const endOfDay = new Date(d.setHours(23, 59, 59, 999));
      query.createdAt = { $gte: startOfDay, $lte: endOfDay };
    }

    const orders = await Order.find(query)
      .populate('items.menuItem')
      .populate('customer', 'fullName email mobileNumber')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single order details
// @route   GET /api/orders/:id
// @access  Public (Guest or Customer) / Staff / Admin
exports.getOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('items.menuItem')
      .populate('table')
      .populate('offerApplied');

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.status(200).json({
      success: true,
      order,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update counter payment collection status
// @route   PATCH /api/orders/:id/payment
// @access  Private/Staff/Admin
exports.updatePaymentStatus = async (req, res, next) => {
  try {
    const { paymentStatus, counterPaymentMode } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const prevStatus = order.paymentStatus;
    order.paymentStatus = paymentStatus;

    if (paymentStatus === 'PAID') {
      const rawMode = (counterPaymentMode || '').trim().toLowerCase();
      let normalizedMode = 'Cash';
      if (rawMode === 'upi' || rawMode === 'upi at counter') normalizedMode = 'UPI at Counter';
      else if (rawMode === 'card' || rawMode === 'card at counter') normalizedMode = 'Card at Counter';

      order.paymentCollectedAt = new Date();
      order.paymentCollectedBy = req.user._id;
      order.counterPaymentMode = normalizedMode;
      await order.save();

      // Award loyalty points on verified payment
      await awardLoyaltyPoints(order);

      // Progress 5-Stage Gift Card Task once payment is PAID and order is SERVED/delivered
      if (order.kitchenStatus === 'SERVED') {
        let taskEmail = order.customerEmail;
        let taskName = order.customerName;
        if (!taskEmail && order.customer) {
          const customerUser = await User.findById(order.customer).select('email fullName');
          taskEmail = customerUser?.email;
          taskName = customerUser?.fullName || taskName;
        }
        if (taskEmail) {
          await processOrderForGiftCardTask({
            email: taskEmail,
            customerName: taskName,
            userId: order.customer || null,
            billAmount: order.finalAmount,
            orderId: order._id,
            orderNumber: order.orderNumber,
            issuedByUserId: req.user._id,
          });
        }
      }

      await logAudit(req, 'PAYMENT_COLLECTED', 'Order', {
        orderNumber: order.orderNumber,
        amount: order.finalAmount,
        mode: order.counterPaymentMode,
      });
    } else if (paymentStatus === 'REFUNDED') {
      await order.save();
      // Reverse loyalty points & restore ingredients
      await reverseLoyaltyPoints(order, req.user);
      await restoreOrderIngredients(order, req.user);

      await logAudit(req, 'PAYMENT_REFUNDED', 'Order', {
        orderNumber: order.orderNumber,
        amount: order.finalAmount,
      });
    } else {
      await order.save();
    }

    emitEvent('orderPaymentUpdated', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      paymentStatus: order.paymentStatus,
      counterPaymentMode: order.counterPaymentMode,
    });

    res.status(200).json({
      success: true,
      message: `Order payment status marked as ${paymentStatus}`,
      order,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Cancel order
// @route   PATCH /api/orders/:id/cancel
// @access  Private (Customer owner, Staff, or Admin)
exports.cancelOrder = async (req, res, next) => {
  try {
    const { cancellationReason } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (req.user.role === 'customer') {
      const isOwner =
        (order.customer && order.customer.toString() === req.user._id.toString()) ||
        (order.customerEmail && order.customerEmail.toLowerCase() === req.user.email.toLowerCase());
      if (!isOwner) {
        return res.status(403).json({ success: false, message: 'Not authorized to cancel this order' });
      }
    }

    if (order.kitchenStatus === 'CANCELLED') {
      return res.status(400).json({
        success: false,
        message: 'Order is already cancelled',
      });
    }

    if (order.kitchenStatus === 'SERVED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel an order that has already been served',
      });
    }

    order.kitchenStatus = 'CANCELLED';
    order.notes = (order.notes ? order.notes + ' | ' : '') + `Cancelled: ${cancellationReason || 'No reason provided'}`;
    await order.save();

    // Restore ingredients
    await restoreOrderIngredients(order, req.user);

    // Free table if dine-in
    if (order.table) {
      await Table.findByIdAndUpdate(order.table, { status: 'Available' });
    }

    emitEvent('orderCancelled', { orderId: order._id, orderNumber: order.orderNumber });

    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully and inventory restored',
      order,
    });
  } catch (err) {
    next(err);
  }
};
