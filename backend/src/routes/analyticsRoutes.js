const express = require('express');
const router = express.Router();
const {
  getDashboardStats,
  getSalesAnalytics,
  exportSalesCSV,
} = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.use(protect);
router.use(authorize('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/sales', getSalesAnalytics);
router.get('/export-csv', exportSalesCSV);

module.exports = router;
