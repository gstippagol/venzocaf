const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const CafeSetting = require('../models/CafeSetting');

/**
 * Get AI Smart Recommendations for a customer or session
 */
const getRecommendations = async (userId = null, currentItemIds = []) => {
  const settings = await CafeSetting.findOne();
  const strategies = settings?.recommendationStrategies || {
    popularity: true,
    timeOfDay: true,
    frequentlyBoughtTogether: true,
    categoryBased: true,
  };

  const now = new Date();
  const hour = now.getHours();

  let recommendedItems = [];
  const recommendedIds = new Set(currentItemIds.map(String));

  // 1. Time-of-day heuristic
  // Morning (7 - 11): Hot Coffee, Tea, Sandwiches
  // Afternoon (11 - 16): Lunch Combos, Burgers, Pizza, Cold Coffee
  // Evening (16 - 20): Milkshakes, Snacks, Brownies, Frappuccinos
  // Night (20 - 24): Desserts, Light snacks, Herbal tea
  let timeOfDayKeywords = [];
  let timeLabel = '';
  if (hour >= 6 && hour < 11) {
    timeOfDayKeywords = ['coffee', 'tea', 'sandwich', 'cappuccino', 'latte', 'espresso'];
    timeLabel = 'Morning Boost';
  } else if (hour >= 11 && hour < 16) {
    timeOfDayKeywords = ['burger', 'pizza', 'pasta', 'cold coffee', 'combo'];
    timeLabel = 'Afternoon Lunch Favorites';
  } else if (hour >= 16 && hour < 20) {
    timeOfDayKeywords = ['frappuccino', 'milkshake', 'brownie', 'fries', 'garlic bread', 'snacks'];
    timeLabel = 'Evening Treats & Bites';
  } else {
    timeOfDayKeywords = ['dessert', 'brownie', 'mousse', 'ice cream', 'green tea'];
    timeLabel = 'Late Night Indulgence';
  }

  // 2. If user is logged in, check past orders
  let pastCategories = [];
  if (userId) {
    const pastOrders = await Order.find({ customer: userId, paymentStatus: 'PAID' })
      .populate('items.menuItem')
      .sort({ createdAt: -1 })
      .limit(5);

    pastOrders.forEach((o) => {
      o.items.forEach((it) => {
        if (it.menuItem && it.menuItem.category) {
          pastCategories.push(it.menuItem.category.toString());
        }
      });
    });
  }

  // 3. Frequently bought together combinations
  // e.g. If currentItemIds has coffee, recommend Brownie, Garlic Bread, Cookies
  const crossSellItems = await MenuItem.find({
    isAvailable: true,
    $or: [
      { name: { $regex: /brownie|garlic bread|fries|cookie|sandwich/i } },
      { isPopular: true },
    ],
  })
    .populate('category')
    .limit(6);

  // 4. Query items matching time-of-day or popularity
  const timeQuery = timeOfDayKeywords.map((k) => ({
    name: { $regex: k, $options: 'i' },
  }));

  const timeMatchedItems = await MenuItem.find({
    isAvailable: true,
    $or: timeQuery,
  })
    .populate('category')
    .limit(6);

  // 5. Popular items
  const popularItems = await MenuItem.find({
    isAvailable: true,
    isPopular: true,
  })
    .populate('category')
    .limit(8);

  // Combine results with prioritization and deduplication
  const combineCandidates = [...timeMatchedItems, ...crossSellItems, ...popularItems];

  for (const item of combineCandidates) {
    const idStr = item._id.toString();
    if (!recommendedIds.has(idStr)) {
      recommendedIds.add(idStr);
      recommendedItems.push({
        _id: item._id,
        name: item.name,
        price: item.price,
        image: item.image,
        description: item.description,
        isVegetarian: item.isVegetarian,
        category: item.category,
        preparationTime: item.preparationTime,
        recommendationReason: timeMatchedItems.some((m) => m._id.equals(item._id))
          ? `Perfect for ${timeLabel}`
          : item.isPopular
          ? 'Customer Favorite'
          : 'Frequently Paired Together',
      });
    }
    if (recommendedItems.length >= 8) break;
  }

  return {
    timeLabel,
    recommendations: recommendedItems,
  };
};

module.exports = {
  getRecommendations,
};
