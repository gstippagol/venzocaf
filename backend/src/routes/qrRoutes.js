const express = require('express');
const router = express.Router();
const { verifyQRToken, getAllQRCodes } = require('../controllers/qrController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roles');

router.get('/verify/:token', verifyQRToken);
router.get('/all', protect, authorize('admin'), getAllQRCodes);

module.exports = router;
