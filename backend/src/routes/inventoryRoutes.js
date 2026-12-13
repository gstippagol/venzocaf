const express = require('express');
const router = express.Router();
const {
  getInventorySummary,
  recordPurchase,
  recordWastage,
  getInventoryTransactions,
  getWeeklyWastageReport,
} = require('../controllers/inventoryController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.use(protect);
router.use(authorize('admin', 'staff'));

router.get('/summary', getInventorySummary);
router.get('/weekly-wastage', getWeeklyWastageReport);
router.post('/purchase', authorize('admin'), recordPurchase);
router.post('/wastage', recordWastage);
router.get('/transactions', authorize('admin'), getInventoryTransactions);

module.exports = router;
