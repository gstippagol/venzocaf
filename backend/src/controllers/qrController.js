const Table = require('../models/Table');

// @desc    Verify QR token and return table details
// @route   GET /api/qr/verify/:token
// @access  Public
exports.verifyQRToken = async (req, res, next) => {
  try {
    const { token } = req.params;

    const table = await Table.findOne({ qrCodeToken: token, isActive: true });

    if (!table) {
      return res.status(404).json({
        success: false,
        message: 'Invalid or deactivated QR code. Please ask the cafe staff for assistance.',
      });
    }

    // Increment usage count
    table.qrUsageCount += 1;
    await table.save();

    res.status(200).json({
      success: true,
      verified: true,
      table: {
        _id: table._id,
        tableNumber: table.tableNumber,
        location: table.location,
        capacity: table.capacity,
        status: table.status,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all table QR codes for printing
// @route   GET /api/qr/all
// @access  Private/Admin
exports.getAllQRCodes = async (req, res, next) => {
  try {
    const tables = await Table.find({ isActive: true }).select(
      'tableNumber location capacity qrCodeToken qrCodeDataUrl qrUsageCount status'
    );

    res.status(200).json({
      success: true,
      tables,
    });
  } catch (err) {
    next(err);
  }
};
