const Order = require('../models/Order');
const Booking = require('../models/Booking');
const User = require('../models/User');
const MenuItem = require('../models/MenuItem');
const Table = require('../models/Table');
const Ingredient = require('../models/Ingredient');

// @desc    Get Admin Dashboard Quick Stats & KPI
// @route   GET /api/analytics/dashboard
// @access  Private/Admin
exports.getDashboardStats = async (req, res, next) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // 1. Total revenue collected (PAID only)
    const paidOrders = await Order.find({ paymentStatus: 'PAID' });
    const totalRevenueCollected = paidOrders.reduce((sum, o) => sum + (o.finalAmount || 0), 0);

    // 2. Today's revenue collected
    const todayPaidOrders = paidOrders.filter((o) => new Date(o.createdAt) >= todayStart);
    const todayRevenue = todayPaidOrders.reduce((sum, o) => sum + (o.finalAmount || 0), 0);

    // 3. Outstanding collections (UNPAID orders)
    const unpaidOrders = await Order.find({ paymentStatus: 'UNPAID', kitchenStatus: { $ne: 'CANCELLED' } });
    const outstandingCollections = unpaidOrders.reduce((sum, o) => sum + (o.finalAmount || 0), 0);

    // 4. Orders metrics
    const totalOrdersCount = await Order.countDocuments();
    const pendingOrdersCount = await Order.countDocuments({
      kitchenStatus: { $in: ['NEW', 'ACCEPTED', 'PREPARING'] },
    });
    const completedOrdersCount = await Order.countDocuments({ kitchenStatus: 'SERVED' });

    // 5. Bookings metrics
    const totalBookingsCount = await Booking.countDocuments();
    const todayBookingsCount = await Booking.countDocuments({
      bookingDate: { $gte: todayStart },
      status: { $in: ['Pending', 'Confirmed'] },
    });

    // 6. Customers count
    const totalCustomersCount = await User.countDocuments({ role: 'customer' });

    // 7. Tables availability
    const totalTables = await Table.countDocuments({ isActive: true });
    const availableTables = await Table.countDocuments({ isActive: true, status: 'Available' });

    // 8. Low stock alert count
    const ingredients = await Ingredient.find();
    const lowStockCount = ingredients.filter((ing) => ing.currentStock <= ing.minStockAlert).length;

    // 9. Active menu items count
    const activeMenuItems = await MenuItem.countDocuments({ isAvailable: true });

    res.status(200).json({
      success: true,
      stats: {
        totalRevenueCollected,
        todayRevenue,
        outstandingCollections,
        totalOrdersCount,
        pendingOrdersCount,
        completedOrdersCount,
        totalBookingsCount,
        todayBookingsCount,
        totalCustomersCount,
        totalTables,
        availableTables,
        lowStockCount,
        activeMenuItems,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get Detailed Revenue & Sales Trends Analytics
// @route   GET /api/analytics/sales
// @access  Private/Admin
exports.getSalesAnalytics = async (req, res, next) => {
  try {
    const { days = 7 } = req.query;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - Number(days));

    const orders = await Order.find({
      createdAt: { $gte: sinceDate },
    }).sort({ createdAt: 1 });

    // Aggregations
    let paymentModeBreakdown = {
      Cash: 0,
      'Card at Counter': 0,
      'UPI at Counter': 0,
      Unpaid: 0,
    };

    let totalDiscounts = 0;
    let totalRefunds = 0;

    // Daily revenue trend
    let dailyMap = {};
    for (let i = 0; i < Number(days); i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().split('T')[0];
      dailyMap[dateKey] = { date: dateKey, revenue: 0, orders: 0 };
    }

    orders.forEach((o) => {
      const dateKey = new Date(o.createdAt).toISOString().split('T')[0];
      if (dailyMap[dateKey]) {
        dailyMap[dateKey].orders += 1;
        if (o.paymentStatus === 'PAID') {
          dailyMap[dateKey].revenue += o.finalAmount;
        }
      }

      if (o.paymentStatus === 'PAID') {
        const mode = o.counterPaymentMode || 'Cash';
        paymentModeBreakdown[mode] = (paymentModeBreakdown[mode] || 0) + o.finalAmount;
      } else if (o.paymentStatus === 'UNPAID') {
        paymentModeBreakdown['Unpaid'] += o.finalAmount;
      } else if (o.paymentStatus === 'REFUNDED') {
        totalRefunds += o.finalAmount;
      }

      totalDiscounts += o.discountAmount || 0;
    });

    const dailyTrend = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

    // Best selling items analysis
    let itemSalesMap = {};
    orders.forEach((o) => {
      if (o.kitchenStatus !== 'CANCELLED') {
        o.items.forEach((it) => {
          if (!itemSalesMap[it.name]) {
            itemSalesMap[it.name] = { name: it.name, quantity: 0, revenue: 0 };
          }
          itemSalesMap[it.name].quantity += it.quantity;
          itemSalesMap[it.name].revenue += it.itemTotal;
        });
      }
    });

    const bestSellingItems = Object.values(itemSalesMap)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10);

    // Peak hours analysis (0 to 23)
    let hourlyOrders = Array(24).fill(0);
    orders.forEach((o) => {
      const hour = new Date(o.createdAt).getHours();
      hourlyOrders[hour] += 1;
    });

    const peakHoursData = hourlyOrders.map((count, hr) => ({
      hour: `${hr}:00`,
      orders: count,
    }));

    res.status(200).json({
      success: true,
      dailyTrend,
      paymentModeBreakdown,
      bestSellingItems,
      peakHoursData,
      totalDiscounts,
      totalRefunds,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Export Sales CSV
// @route   GET /api/analytics/export-csv
// @access  Private/Admin
exports.exportSalesCSV = async (req, res, next) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(1000);

    let csv = 'Order Number,Date,Type,Table,Customer,Subtotal,Discount,Final Amount,Payment Status,Payment Mode,Kitchen Status\n';
    orders.forEach((o) => {
      const dateStr = new Date(o.createdAt).toLocaleDateString();
      csv += `"${o.orderNumber}","${dateStr}","${o.orderType}","${o.tableNumber}","${o.customerName}",${o.subtotal},${o.discountAmount},${o.finalAmount},"${o.paymentStatus}","${o.counterPaymentMode}","${o.kitchenStatus}"\n`;
    });

    res.header('Content-Type', 'text/csv');
    res.attachment('venzo-cafe-sales-report.csv');
    return res.send(csv);
  } catch (err) {
    next(err);
  }
};
