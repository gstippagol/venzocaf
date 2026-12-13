const express = require('express');
const router = express.Router();
const {
  getActiveOffers,
  validateOfferCode,
  getAllOffers,
  createOffer,
  updateOffer,
  deleteOffer,
} = require('../controllers/offerController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/active', getActiveOffers);
router.post('/validate', validateOfferCode);

// Admin
router.get('/', protect, authorize('admin'), getAllOffers);
router.post('/', protect, authorize('admin'), createOffer);
router.put('/:id', protect, authorize('admin'), updateOffer);
router.delete('/:id', protect, authorize('admin'), deleteOffer);

module.exports = router;
