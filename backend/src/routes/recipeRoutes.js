const express = require('express');
const router = express.Router();
const {
  getRecipes,
  getRecipeByItem,
  saveRecipe,
} = require('../controllers/recipeController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.use(protect);
router.use(authorize('admin', 'staff'));

router.get('/', getRecipes);
router.get('/item/:menuItemId', getRecipeByItem);
router.post('/', authorize('admin'), saveRecipe);

module.exports = router;
