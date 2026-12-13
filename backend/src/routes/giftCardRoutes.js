const express = require('express');
const router = express.Router();
const {
  checkGiftCardBalance,
  getMyGiftCards,
  issueGiftCard,
  getAllGiftCards,
  getGiftCardTransactions,
  getAllGiftCardTasks,
  logTaskBillByEmail,
  resetGiftCardTask,
  getMyGiftCardTask,
} = require('../controllers/giftCardController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/balance/:code', checkGiftCardBalance);
router.get('/my', protect, getMyGiftCards);
router.get('/my-task', protect, getMyGiftCardTask);
router.get('/tasks', protect, authorize('admin', 'staff'), getAllGiftCardTasks);
router.post('/tasks/log', protect, authorize('admin', 'staff'), logTaskBillByEmail);
router.post('/tasks/:id/reset', protect, authorize('admin'), resetGiftCardTask);
router.post('/issue', protect, authorize('admin', 'staff'), issueGiftCard);
router.get('/', protect, authorize('admin'), getAllGiftCards);
router.get('/:id/transactions', protect, authorize('admin'), getGiftCardTransactions);

module.exports = router;
