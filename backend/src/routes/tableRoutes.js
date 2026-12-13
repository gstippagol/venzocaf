const express = require('express');
const router = express.Router();
const {
  getTables,
  getTable,
  createTable,
  updateTable,
  updateTableStatus,
  regenerateQR,
  deleteTable,
} = require('../controllers/tableController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/', getTables);
router.get('/:id', getTable);

// Staff/Admin status update
router.patch('/:id/status', protect, authorize('admin', 'staff'), updateTableStatus);

// Admin controls
router.post('/', protect, authorize('admin'), createTable);
router.put('/:id', protect, authorize('admin'), updateTable);
router.post('/:id/regenerate-qr', protect, authorize('admin'), regenerateQR);
router.delete('/:id', protect, authorize('admin'), deleteTable);

module.exports = router;
