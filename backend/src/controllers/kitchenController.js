const Order = require('../models/Order');
const Table = require('../models/Table');
const User = require('../models/User');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');
const { processOrderForGiftCardTask } = require('../services/giftCardTaskService');

// @desc    Get active orders for Kitchen Display System (KDS)
// @route   GET /api/kitchen/orders
// @access  Private/Staff/Admin
exports.getKitchenOrders = async (req, res, next) => {
  try {
    const { status, orderType } = req.query;
    let query = {
      kitchenStatus: { $in: ['NEW', 'ACCEPTED', 'PREPARING', 'READY'] },
    };

    if (status && status !== 'ALL') {
      query.kitchenStatus = status;
    }

    if (orderType && orderType !== 'ALL') {
      query.orderType = orderType;
    }

    const orders = await Order.find(query)
      .populate('items.menuItem', 'name preparationTime')
      .sort({ createdAt: 1 }); // Oldest first (FIFO for kitchen)

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update kitchen status of an order
// @route   PATCH /api/kitchen/orders/:id/status
// @access  Private/Staff/Admin
exports.updateKitchenOrderStatus = async (req, res, next) => {
  try {
    const { kitchenStatus } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const prevStatus = order.kitchenStatus;
    order.kitchenStatus = kitchenStatus;

    if (kitchenStatus === 'ACCEPTED' && !order.kitchenAcceptedAt) {
      order.kitchenAcceptedAt = new Date();
    } else if (kitchenStatus === 'READY' && !order.kitchenReadyAt) {
      order.kitchenReadyAt = new Date();
      // Mark all items as ready
      order.items.forEach((it) => {
        it.itemKitchenStatus = 'READY';
      });
    } else if (kitchenStatus === 'SERVED') {
      const allItemsReady = order.items.every((it) => it.itemKitchenStatus === 'READY');
      if (!allItemsReady) {
        return res.status(400).json({
          success: false,
          message: 'All items must be checked as ready before marking the order as served.',
        });
      }
      order.kitchenServedAt = new Date();
      // If dine-in, check if table can be cleared or stays occupied
    }

    await order.save();

    if (kitchenStatus === 'SERVED' && order.paymentStatus === 'PAID') {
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

    emitEvent('orderKitchenStatusUpdated', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      kitchenStatus: order.kitchenStatus,
      tableNumber: order.tableNumber,
    });

    res.status(200).json({
      success: true,
      message: `Order #${order.orderNumber} status changed from ${prevStatus} to ${kitchenStatus}`,
      order,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update single item status in kitchen card
// @route   PATCH /api/kitchen/orders/:id/items/:itemId/status
// @access  Private/Staff/Admin
exports.updateItemStatus = async (req, res, next) => {
  try {
    const { status } = req.body; // PENDING, PREPARING, READY
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const item = order.items.id(req.params.itemId);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found in order' });
    }

    item.itemKitchenStatus = status;

    // Check if all items are ready, auto-update order to READY; if any item is unchecked, revert to PREPARING
    const allReady = order.items.every((it) => it.itemKitchenStatus === 'READY');
    if (allReady && order.kitchenStatus !== 'SERVED') {
      order.kitchenStatus = 'READY';
      order.kitchenReadyAt = new Date();
    } else if (!allReady && ['NEW', 'ACCEPTED', 'READY'].includes(order.kitchenStatus)) {
      order.kitchenStatus = 'PREPARING';
    }

    await order.save();

    emitEvent('orderKitchenStatusUpdated', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      kitchenStatus: order.kitchenStatus,
    });

    res.status(200).json({
      success: true,
      message: `Item status updated to ${status}`,
      order,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update estimated preparation time
// @route   PATCH /api/kitchen/orders/:id/estimate
// @access  Private/Staff/Admin
exports.updateEstimatedTime = async (req, res, next) => {
  try {
    const { additionalMinutes } = req.body;
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    order.estimatedPreparationMinutes += Number(additionalMinutes) || 5;
    order.preparationDeadline = new Date(
      new Date(order.preparationDeadline).getTime() + (Number(additionalMinutes) || 5) * 60 * 1000
    );
    await order.save();

    emitEvent('orderEstimateUpdated', {
      orderId: order._id,
      newDeadline: order.preparationDeadline,
    });

    res.status(200).json({
      success: true,
      message: 'Preparation deadline extended',
      order,
    });
  } catch (err) {
    next(err);
  }
};
