const express = require('express');
const router = express.Router();
const {
  getCustomizationGroups,
  createCustomizationGroup,
  updateCustomizationGroup,
  deleteCustomizationGroup,
} = require('../controllers/customizationController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/', getCustomizationGroups);
router.post('/', protect, authorize('admin'), createCustomizationGroup);
router.put('/:id', protect, authorize('admin'), updateCustomizationGroup);
router.delete('/:id', protect, authorize('admin'), deleteCustomizationGroup);

module.exports = router;
