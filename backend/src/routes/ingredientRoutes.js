const express = require('express');
const router = express.Router();
const {
  getIngredients,
  createIngredient,
  updateIngredient,
  deleteIngredient,
} = require('../controllers/ingredientController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.use(protect);
router.use(authorize('admin', 'staff'));

router.get('/', getIngredients);
router.post('/', authorize('admin'), createIngredient);
router.put('/:id', authorize('admin'), updateIngredient);
router.delete('/:id', authorize('admin'), deleteIngredient);

module.exports = router;
