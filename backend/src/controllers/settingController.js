const CafeSetting = require('../models/CafeSetting');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');

// @desc    Get cafe settings (Branding, hours, contact, rules)
// @route   GET /api/settings
// @access  Public
exports.getSettings = async (req, res, next) => {
  try {
    let settings = await CafeSetting.findOne();
    if (!settings) {
      settings = await CafeSetting.create({});
    }
    res.status(200).json({ success: true, settings });
  } catch (err) {
    next(err);
  }
};

// @desc    Update cafe settings
// @route   PUT /api/settings
// @access  Private/Admin
exports.updateSettings = async (req, res, next) => {
  try {
    let settings = await CafeSetting.findOne();
    if (!settings) {
      settings = await CafeSetting.create(req.body);
    } else {
      settings = await CafeSetting.findByIdAndUpdate(settings._id, req.body, {
        new: true,
        runValidators: true,
      });
    }

    await logAudit(req, 'UPDATE', 'Settings', req.body);
    emitEvent('settingsUpdated', settings);

    res.status(200).json({
      success: true,
      message: 'Cafe settings updated successfully',
      settings,
    });
  } catch (err) {
    next(err);
  }
};
