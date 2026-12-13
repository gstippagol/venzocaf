const { getRecommendations } = require('../services/recommendationService');
const CafeSetting = require('../models/CafeSetting');
const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');
const Ingredient = require('../models/Ingredient');
const InventoryTransaction = require('../models/InventoryTransaction');
const logAudit = require('../middleware/auditLogger');

// @desc    Get AI Food Recommendations
// @route   GET /api/recommendations
// @access  Public (Optional Customer Auth)
exports.getAIRecommendations = async (req, res, next) => {
  try {
    const userId = req.user ? req.user._id : null;
    const currentItemIds = req.query.currentItemIds ? req.query.currentItemIds.split(',') : [];

    const result = await getRecommendations(userId, currentItemIds);

    res.status(200).json({
      success: true,
      timeLabel: result.timeLabel,
      recommendations: result.recommendations,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update recommendation engine strategies (Admin)
// @route   PUT /api/recommendations/strategies
// @access  Private/Admin
exports.updateStrategies = async (req, res, next) => {
  try {
    const { strategies } = req.body;
    let setting = await CafeSetting.findOne();
    if (!setting) {
      setting = await CafeSetting.create({});
    }

    setting.recommendationStrategies = {
      ...setting.recommendationStrategies,
      ...strategies,
    };
    await setting.save();

    await logAudit(req, 'UPDATE_AI_STRATEGIES', 'Settings', { strategies });

    res.status(200).json({
      success: true,
      message: 'AI recommendation strategies updated',
      strategies: setting.recommendationStrategies,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get AI Sales Insights, Top Selling Items, & Next Predictions (Admin)
// @route   GET /api/recommendations/insights
// @access  Private/Admin/Staff
exports.getCafeSalesPredictions = async (req, res, next) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 30);

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 7);

    const [orders, menuItems, ingredients, recentWastage] = await Promise.all([
      Order.find({
        kitchenStatus: { $ne: 'CANCELLED' },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .populate({
          path: 'items.menuItem',
          select: 'name image price category',
          populate: { path: 'category', select: 'name' },
        })
        .lean(),
      MenuItem.find({ isAvailable: true }).populate('category', 'name').lean(),
      Ingredient.find().lean(),
      InventoryTransaction.find({
        type: 'WASTAGE',
        createdAt: { $gte: sevenDaysAgo },
      })
        .populate('ingredient', 'name unit')
        .lean(),
    ]);

    const itemStatsMap = {};
    const categoryStatsMap = {};
    const timeBuckets = {
      'Morning (8 AM - 12 PM)': 0,
      'Afternoon (12 PM - 4 PM)': 0,
      'Evening (4 PM - 8 PM)': 0,
      'Night (8 PM - 11 PM)': 0,
    };

    let last7DaysOrders = 0;
    let last7DaysRevenue = 0;

    for (const order of orders) {
      const created = new Date(order.createdAt);
      if (created >= sevenDaysAgo) {
        last7DaysOrders += 1;
        last7DaysRevenue += order.finalAmount || 0;
      }

      const hour = created.getHours();
      if (hour < 12) timeBuckets['Morning (8 AM - 12 PM)'] += 1;
      else if (hour < 16) timeBuckets['Afternoon (12 PM - 4 PM)'] += 1;
      else if (hour < 20) timeBuckets['Evening (4 PM - 8 PM)'] += 1;
      else timeBuckets['Night (8 PM - 11 PM)'] += 1;

      for (const line of order.items || []) {
        const key = line.menuItem?._id?.toString() || line.name;
        const catName = line.menuItem?.category?.name || 'Cafe Menu';
        if (!itemStatsMap[key]) {
          itemStatsMap[key] = {
            menuItemId: line.menuItem?._id || null,
            name: line.name,
            categoryName: catName,
            image: line.menuItem?.image || '',
            totalQuantity: 0,
            totalRevenue: 0,
            orderCount: 0,
          };
        }
        itemStatsMap[key].totalQuantity += line.quantity || 1;
        itemStatsMap[key].totalRevenue += line.itemTotal || 0;
        itemStatsMap[key].orderCount += 1;

        if (!categoryStatsMap[catName]) {
          categoryStatsMap[catName] = { categoryName: catName, totalQuantity: 0, totalRevenue: 0 };
        }
        categoryStatsMap[catName].totalQuantity += line.quantity || 1;
        categoryStatsMap[catName].totalRevenue += line.itemTotal || 0;
      }
    }

    const topSellingItems = Object.values(itemStatsMap)
      .sort((a, b) => b.totalQuantity - a.totalQuantity)
      .slice(0, 10);

    const topCategories = Object.values(categoryStatsMap)
      .sort((a, b) => b.totalQuantity - a.totalQuantity)
      .slice(0, 6);

    const peakEntry = Object.entries(timeBuckets).sort((a, b) => b[1] - a[1])[0];
    const peakWindow = peakEntry && peakEntry[1] > 0 ? peakEntry[0] : 'Evening (4 PM - 8 PM)';

    const expectedDailyOrders = last7DaysOrders > 0 ? Math.max(1, Math.round(last7DaysOrders / 7)) : 0;
    const avgOrderValue = last7DaysOrders > 0 ? Math.round(last7DaysRevenue / last7DaysOrders) : 0;
    const expectedNextDayRevenue = expectedDailyOrders * avgOrderValue;

    const currentHour = now.getHours();
    let nextRushWindow = 'Evening (4 PM - 8 PM)';
    if (currentHour < 11) nextRushWindow = 'Afternoon (12 PM - 4 PM)';
    else if (currentHour < 16) nextRushWindow = 'Evening (4 PM - 8 PM)';
    else if (currentHour < 20) nextRushWindow = 'Night (8 PM - 11 PM)';
    else nextRushWindow = 'Tomorrow Morning (8 AM - 12 PM)';

    const suggestions = [];

    if (topSellingItems.length > 0) {
      const top1 = topSellingItems[0];
      suggestions.push({
        type: 'TOP_SELLER',
        title: `Most Sold Item: ${top1.name}`,
        detail: `${top1.name} (${top1.categoryName}) leads with ${top1.totalQuantity} units sold (₹${top1.totalRevenue}). Keep ingredients prepped before ${peakWindow}.`,
        priority: 'high',
      });
    } else {
      const featured = menuItems.filter((m) => m.isFeatured || m.isPopular).slice(0, 3);
      suggestions.push({
        type: 'LAUNCH_TIP',
        title: 'No Recent Orders Yet — Promote Signature Items',
        detail: featured.length
          ? `Feature ${featured.map((f) => f.name).join(', ')} on table tents and QR menus to drive initial orders.`
          : 'Promote your signature combos during peak cafe hours to gather live sales trends.',
        priority: 'medium',
      });
    }

    const lowStocks = ingredients.filter((i) => i.currentStock <= i.minStockAlert);
    if (lowStocks.length > 0) {
      suggestions.push({
        type: 'STOCK_ALERT',
        title: `Restock Needed Before Next Rush (${lowStocks.length} items)`,
        detail: `${lowStocks
          .slice(0, 4)
          .map((i) => `${i.name} (${i.currentStock} ${i.unit} left)`)
          .join(', ')} may run out during ${nextRushWindow}.`,
        priority: 'high',
      });
    }

    const wasteByIng = {};
    for (const w of recentWastage) {
      const name = w.ingredient?.name || 'Stock Item';
      const unit = w.ingredient?.unit || w.unit || 'units';
      if (!wasteByIng[name]) wasteByIng[name] = { name, unit, qty: 0 };
      wasteByIng[name].qty += Math.abs(w.quantityDelta || 0);
    }
    const topWasted = Object.values(wasteByIng).sort((a, b) => b.qty - a.qty)[0];
    if (topWasted) {
      suggestions.push({
        type: 'WASTE_REDUCTION',
        title: `Reduce End-of-Day Wastage on ${topWasted.name}`,
        detail: `${topWasted.qty} ${topWasted.unit} of ${topWasted.name} was wasted in the last 7 days. Consider smaller prep batches toward closing.`,
        priority: 'medium',
      });
    }

    if (topCategories.length >= 2) {
      suggestions.push({
        type: 'CROSS_SELL',
        title: `Next Combo Prediction: ${topCategories[0].categoryName} + ${topCategories[1].categoryName}`,
        detail: `Customers frequently order ${topCategories[0].categoryName} and ${topCategories[1].categoryName}. Expect higher combined demand during ${nextRushWindow}.`,
        priority: 'medium',
      });
    }

    res.status(200).json({
      success: true,
      totalOrdersAnalyzed: orders.length,
      topSellingItems,
      topCategories,
      timeBuckets,
      predictions: {
        peakWindow,
        nextRushWindow,
        expectedDailyOrders,
        avgOrderValue,
        expectedNextDayRevenue,
        likelyTopItemsNext: topSellingItems.slice(0, 4),
      },
      suggestions,
    });
  } catch (err) {
    next(err);
  }
};
