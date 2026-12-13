const express = require('express');
const router = express.Router();
const {
  getKitchenOrders,
  updateKitchenOrderStatus,
  updateItemStatus,
  updateEstimatedTime,
} = require('../controllers/kitchenController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.use(protect);
router.use(authorize('admin', 'staff'));

router.get('/orders', getKitchenOrders);
router.patch('/orders/:id/status', updateKitchenOrderStatus);
router.patch('/orders/:id/items/:itemId/status', updateItemStatus);
router.patch('/orders/:id/estimate', updateEstimatedTime);

module.exports = router;
