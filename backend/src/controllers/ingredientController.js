const Ingredient = require('../models/Ingredient');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');

// @desc    Get all ingredients
// @route   GET /api/ingredients
// @access  Private/Staff/Admin
exports.getIngredients = async (req, res, next) => {
  try {
    const ingredients = await Ingredient.find().sort({ name: 1 });
    res.status(200).json({ success: true, count: ingredients.length, ingredients });
  } catch (err) {
    next(err);
  }
};

// @desc    Create new ingredient
// @route   POST /api/ingredients
// @access  Private/Admin
exports.createIngredient = async (req, res, next) => {
  try {
    const { name, unit, currentStock, minStockAlert, costPerUnit, supplier } = req.body;

    const existing = await Ingredient.findOne({ name: { $regex: `^${name}$`, $options: 'i' } });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Ingredient with this name already exists' });
    }

    const ingredient = await Ingredient.create({
      name,
      unit,
      currentStock: Number(currentStock) || 0,
      minStockAlert: Number(minStockAlert) || 10,
      costPerUnit: Number(costPerUnit) || 0,
      supplier: supplier || 'Venzo Direct Roastery / Dairy',
    });

    await logAudit(req, 'CREATE', 'Ingredient', { name: ingredient.name });
    emitEvent('inventoryUpdated', { ingredientId: ingredient._id, name: ingredient.name });

    res.status(201).json({ success: true, message: 'Stock item created', ingredient });
  } catch (err) {
    next(err);
  }
};

// @desc    Update ingredient
// @route   PUT /api/ingredients/:id
// @access  Private/Admin
exports.updateIngredient = async (req, res, next) => {
  try {
    const ingredient = await Ingredient.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!ingredient) {
      return res.status(404).json({ success: false, message: 'Ingredient not found' });
    }

    await logAudit(req, 'UPDATE', 'Ingredient', { name: ingredient.name });
    emitEvent('inventoryUpdated', { ingredientId: ingredient._id, name: ingredient.name });

    res.status(200).json({ success: true, message: 'Stock item updated', ingredient });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete ingredient
// @route   DELETE /api/ingredients/:id
// @access  Private/Admin
exports.deleteIngredient = async (req, res, next) => {
  try {
    const ingredient = await Ingredient.findByIdAndDelete(req.params.id);
    if (!ingredient) {
      return res.status(404).json({ success: false, message: 'Ingredient not found' });
    }

    await logAudit(req, 'DELETE', 'Ingredient', { name: ingredient.name });
    emitEvent('inventoryUpdated', { ingredientId: req.params.id, deleted: true });

    res.status(200).json({ success: true, message: 'Stock item deleted' });
  } catch (err) {
    next(err);
  }
};
