const Recipe = require('../models/Recipe');
const MenuItem = require('../models/MenuItem');
const logAudit = require('../middleware/auditLogger');

// @desc    Get all recipes
// @route   GET /api/recipes
// @access  Private/Staff/Admin
exports.getRecipes = async (req, res, next) => {
  try {
    const recipes = await Recipe.find()
      .populate('menuItem', 'name price category image')
      .populate('ingredients.ingredient', 'name unit currentStock minStockAlert');

    res.status(200).json({ success: true, count: recipes.length, recipes });
  } catch (err) {
    next(err);
  }
};

// @desc    Get recipe for a menu item
// @route   GET /api/recipes/item/:menuItemId
// @access  Private/Staff/Admin
exports.getRecipeByItem = async (req, res, next) => {
  try {
    const recipe = await Recipe.findOne({ menuItem: req.params.menuItemId })
      .populate('menuItem', 'name price image')
      .populate('ingredients.ingredient', 'name unit currentStock');

    res.status(200).json({ success: true, recipe: recipe || null });
  } catch (err) {
    next(err);
  }
};

// @desc    Create or update recipe for a menu item
// @route   POST /api/recipes
// @access  Private/Admin
exports.saveRecipe = async (req, res, next) => {
  try {
    const { menuItemId, ingredients, notes } = req.body;

    if (!menuItemId || !ingredients || !Array.isArray(ingredients)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide menuItemId and ingredients array',
      });
    }

    let recipe = await Recipe.findOne({ menuItem: menuItemId });

    if (recipe) {
      recipe.ingredients = ingredients;
      recipe.notes = notes || '';
      await recipe.save();
    } else {
      recipe = await Recipe.create({
        menuItem: menuItemId,
        ingredients,
        notes: notes || '',
      });
    }

    const populated = await Recipe.findById(recipe._id)
      .populate('menuItem', 'name price')
      .populate('ingredients.ingredient', 'name unit');

    await logAudit(req, 'SAVE_RECIPE', 'Recipe', { menuItemId });

    res.status(200).json({
      success: true,
      message: 'Recipe saved successfully',
      recipe: populated,
    });
  } catch (err) {
    next(err);
  }
};
