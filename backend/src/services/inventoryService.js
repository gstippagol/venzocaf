const Recipe = require('../models/Recipe');
const Ingredient = require('../models/Ingredient');
const InventoryTransaction = require('../models/InventoryTransaction');
const Notification = require('../models/Notification');
const { emitEvent } = require('./socketService');

/**
 * Deduct ingredients atomically for an order
 */
const deductOrderIngredients = async (order, performedByUser = null) => {
  if (order.isInventoryDeducted) {
    return { success: true, message: 'Ingredients already deducted for this order' };
  }

  const deductions = [];
  const lowStockWarnings = [];

  for (const item of order.items) {
    if (!item.menuItem) continue;

    // Find recipe for this menu item
    const recipe = await Recipe.findOne({ menuItem: item.menuItem }).populate('ingredients.ingredient');
    if (!recipe || !recipe.ingredients || recipe.ingredients.length === 0) {
      continue;
    }

    for (const recipeItem of recipe.ingredients) {
      const ingredient = recipeItem.ingredient;
      if (!ingredient) continue;

      const totalQuantityRequired = recipeItem.quantityRequired * item.quantity;

      // Update ingredient currentStock
      const updatedIngredient = await Ingredient.findByIdAndUpdate(
        ingredient._id,
        {
          $inc: { currentStock: -totalQuantityRequired },
        },
        { new: true }
      );

      // Log transaction
      await InventoryTransaction.create({
        ingredient: ingredient._id,
        type: 'USAGE_ORDER',
        quantityDelta: -totalQuantityRequired,
        balanceAfter: updatedIngredient.currentStock,
        unit: ingredient.unit,
        reason: `Auto deduction for Order #${order.orderNumber} (${item.quantity}x ${item.name})`,
        referenceOrder: order._id,
        performedBy: performedByUser ? performedByUser._id : null,
      });

      deductions.push({
        ingredient: ingredient.name,
        deducted: totalQuantityRequired,
        remaining: updatedIngredient.currentStock,
      });

      // Low stock check
      if (updatedIngredient.currentStock <= updatedIngredient.minStockAlert) {
        lowStockWarnings.push({
          name: updatedIngredient.name,
          current: updatedIngredient.currentStock,
          min: updatedIngredient.minStockAlert,
          unit: updatedIngredient.unit,
        });

        // Create in-app notification
        await Notification.create({
          roleTarget: 'admin',
          title: `Low Stock Alert: ${updatedIngredient.name}`,
          message: `Ingredient '${updatedIngredient.name}' stock is low (${updatedIngredient.currentStock} ${updatedIngredient.unit} remaining, threshold is ${updatedIngredient.minStockAlert} ${updatedIngredient.unit}).`,
          type: 'LOW_STOCK',
          link: '/admin/inventory',
        });

        // Real-time alert to admin
        emitEvent('lowStockAlert', {
          ingredient: updatedIngredient.name,
          stock: updatedIngredient.currentStock,
          unit: updatedIngredient.unit,
        }, 'admin');
      }
    }
  }

  order.isInventoryDeducted = true;
  await order.save();

  return {
    success: true,
    deductions,
    lowStockWarnings,
  };
};

/**
 * Restore ingredients if an order is cancelled
 */
const restoreOrderIngredients = async (order, performedByUser = null) => {
  if (!order.isInventoryDeducted) {
    return { success: true, message: 'Inventory was not deducted for this order' };
  }

  for (const item of order.items) {
    if (!item.menuItem) continue;

    const recipe = await Recipe.findOne({ menuItem: item.menuItem }).populate('ingredients.ingredient');
    if (!recipe || !recipe.ingredients) continue;

    for (const recipeItem of recipe.ingredients) {
      const ingredient = recipeItem.ingredient;
      if (!ingredient) continue;

      const totalQuantityRequired = recipeItem.quantityRequired * item.quantity;

      const updated = await Ingredient.findByIdAndUpdate(
        ingredient._id,
        { $inc: { currentStock: totalQuantityRequired } },
        { new: true }
      );

      await InventoryTransaction.create({
        ingredient: ingredient._id,
        type: 'RETURN_CANCEL',
        quantityDelta: totalQuantityRequired,
        balanceAfter: updated.currentStock,
        unit: ingredient.unit,
        reason: `Restoration for Cancelled Order #${order.orderNumber}`,
        referenceOrder: order._id,
        performedBy: performedByUser ? performedByUser._id : null,
      });
    }
  }

  order.isInventoryDeducted = false;
  await order.save();

  return { success: true };
};

module.exports = {
  deductOrderIngredients,
  restoreOrderIngredients,
};
