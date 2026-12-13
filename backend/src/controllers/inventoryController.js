const Ingredient = require('../models/Ingredient');
const InventoryTransaction = require('../models/InventoryTransaction');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');

// @desc    Get inventory summary and status
// @route   GET /api/inventory/summary
// @access  Private/Staff/Admin
exports.getInventorySummary = async (req, res, next) => {
  try {
    const ingredients = await Ingredient.find().sort({ name: 1 });
    const lowStockItems = ingredients.filter((ing) => ing.currentStock <= ing.minStockAlert);

    res.status(200).json({
      success: true,
      totalIngredients: ingredients.length,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      ingredients,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Record inventory purchase/restock
// @route   POST /api/inventory/purchase
// @access  Private/Admin
exports.recordPurchase = async (req, res, next) => {
  try {
    const { ingredientId, quantity, costPerUnit, supplier, reason } = req.body;

    const ingredient = await Ingredient.findById(ingredientId);
    if (!ingredient) {
      return res.status(404).json({ success: false, message: 'Ingredient not found' });
    }

    const qty = Number(quantity);
    if (qty <= 0) {
      return res.status(400).json({ success: false, message: 'Quantity must be positive' });
    }

    ingredient.currentStock += qty;
    if (costPerUnit) ingredient.costPerUnit = Number(costPerUnit);
    if (supplier) ingredient.supplier = supplier;
    ingredient.lastRestockedAt = new Date();
    await ingredient.save();

    await InventoryTransaction.create({
      ingredient: ingredient._id,
      type: 'PURCHASE',
      quantityDelta: qty,
      balanceAfter: ingredient.currentStock,
      unit: ingredient.unit,
      reason: reason || `Purchased from ${ingredient.supplier}`,
      performedBy: req.user._id,
    });

    await logAudit(req, 'PURCHASE', 'Inventory', {
      ingredient: ingredient.name,
      added: qty,
      newStock: ingredient.currentStock,
    });

    emitEvent('inventoryUpdated', { ingredientId: ingredient._id, name: ingredient.name });

    res.status(200).json({
      success: true,
      message: `Restocked ${qty} ${ingredient.unit} of ${ingredient.name}`,
      ingredient,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Record inventory wastage
// @route   POST /api/inventory/wastage
// @access  Private/Staff/Admin
exports.recordWastage = async (req, res, next) => {
  try {
    const { ingredientId, quantity, reason } = req.body;

    const ingredient = await Ingredient.findById(ingredientId);
    if (!ingredient) {
      return res.status(404).json({ success: false, message: 'Ingredient not found' });
    }

    const qty = Number(quantity);
    if (qty <= 0 || qty > ingredient.currentStock) {
      return res.status(400).json({
        success: false,
        message: 'Invalid wastage quantity (cannot exceed current stock)',
      });
    }

    ingredient.currentStock -= qty;
    await ingredient.save();

    await InventoryTransaction.create({
      ingredient: ingredient._id,
      type: 'WASTAGE',
      quantityDelta: -qty,
      balanceAfter: ingredient.currentStock,
      unit: ingredient.unit,
      reason: reason || 'Spillage or expiration',
      performedBy: req.user._id,
    });

    await logAudit(req, 'WASTAGE', 'Inventory', {
      ingredient: ingredient.name,
      wasted: qty,
      newStock: ingredient.currentStock,
      reason,
    });

    emitEvent('inventoryUpdated', { ingredientId: ingredient._id, name: ingredient.name });

    res.status(200).json({
      success: true,
      message: `Logged wastage of ${qty} ${ingredient.unit} for ${ingredient.name}`,
      ingredient,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get inventory transactions history
// @route   GET /api/inventory/transactions
// @access  Private/Admin
exports.getInventoryTransactions = async (req, res, next) => {
  try {
    const { ingredientId, type } = req.query;
    let query = {};

    if (ingredientId) query.ingredient = ingredientId;
    if (type) query.type = type;

    const transactions = await InventoryTransaction.find(query)
      .populate('ingredient', 'name unit')
      .populate('performedBy', 'fullName email')
      .populate('referenceOrder', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(200);

    res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get weekly wastage report
// @route   GET /api/inventory/weekly-wastage
// @access  Private/Staff/Admin
exports.getWeeklyWastageReport = async (req, res, next) => {
  try {
    const days = Math.max(1, Math.min(90, Number(req.query.days) || 7));
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - (days - 1));
    sinceDate.setHours(0, 0, 0, 0);

    const wastageLogs = await InventoryTransaction.find({
      type: 'WASTAGE',
      createdAt: { $gte: sinceDate },
    })
      .populate('ingredient', 'name unit costPerUnit')
      .populate('performedBy', 'fullName email')
      .sort({ createdAt: -1 });

    const byItemMap = {};
    const byReasonMap = {};
    const dailyMap = {};
    let totalWastageCost = 0;

    for (let i = 0; i < days; i++) {
      const d = new Date(sinceDate);
      d.setDate(sinceDate.getDate() + i);
      const key = d.toISOString().split('T')[0];
      dailyMap[key] = { date: key, events: 0, totalUnits: 0, estimatedCost: 0 };
    }

    for (const log of wastageLogs) {
      const qty = Math.abs(log.quantityDelta || 0);
      const unitCost = log.ingredient?.costPerUnit || 0;
      const cost = qty * unitCost;
      totalWastageCost += cost;

      const itemName = log.ingredient?.name || 'Deleted Item';
      const itemUnit = log.ingredient?.unit || log.unit || 'units';
      const itemKey = log.ingredient?._id?.toString() || itemName;

      if (!byItemMap[itemKey]) {
        byItemMap[itemKey] = {
          ingredientId: log.ingredient?._id || null,
          name: itemName,
          unit: itemUnit,
          totalWasted: 0,
          estimatedCost: 0,
          events: 0,
          reasons: [],
        };
      }
      byItemMap[itemKey].totalWasted += qty;
      byItemMap[itemKey].estimatedCost += cost;
      byItemMap[itemKey].events += 1;
      if (log.reason && !byItemMap[itemKey].reasons.includes(log.reason)) {
        byItemMap[itemKey].reasons.push(log.reason);
      }

      const reasonKey = log.reason || 'Unspecified';
      if (!byReasonMap[reasonKey]) {
        byReasonMap[reasonKey] = { reason: reasonKey, events: 0, totalUnits: 0, estimatedCost: 0 };
      }
      byReasonMap[reasonKey].events += 1;
      byReasonMap[reasonKey].totalUnits += qty;
      byReasonMap[reasonKey].estimatedCost += cost;

      const dayKey = new Date(log.createdAt).toISOString().split('T')[0];
      if (dailyMap[dayKey]) {
        dailyMap[dayKey].events += 1;
        dailyMap[dayKey].totalUnits += qty;
        dailyMap[dayKey].estimatedCost += cost;
      }
    }

    res.status(200).json({
      success: true,
      days,
      sinceDate,
      totalWastageEvents: wastageLogs.length,
      totalWastageCost: Math.round(totalWastageCost * 100) / 100,
      byItem: Object.values(byItemMap).sort((a, b) => b.totalWasted - a.totalWasted),
      byReason: Object.values(byReasonMap).sort((a, b) => b.events - a.events),
      dailyBreakdown: Object.values(dailyMap),
      records: wastageLogs,
    });
  } catch (err) {
    next(err);
  }
};
