const CustomizationGroup = require('../models/CustomizationGroup');
const logAudit = require('../middleware/auditLogger');

// @desc    Get all customization groups
// @route   GET /api/customizations
// @access  Public
exports.getCustomizationGroups = async (req, res, next) => {
  try {
    const groups = await CustomizationGroup.find({ isActive: true }).sort({ name: 1 });
    res.status(200).json({
      success: true,
      count: groups.length,
      groups,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create customization group
// @route   POST /api/customizations
// @access  Private/Admin
exports.createCustomizationGroup = async (req, res, next) => {
  try {
    const group = await CustomizationGroup.create(req.body);
    await logAudit(req, 'CREATE', 'CustomizationGroup', { groupId: group._id, name: group.name });

    res.status(201).json({
      success: true,
      message: 'Customization group created successfully',
      group,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update customization group
// @route   PUT /api/customizations/:id
// @access  Private/Admin
exports.updateCustomizationGroup = async (req, res, next) => {
  try {
    const group = await CustomizationGroup.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!group) {
      return res.status(404).json({ success: false, message: 'Customization group not found' });
    }

    await logAudit(req, 'UPDATE', 'CustomizationGroup', { groupId: group._id, name: group.name });

    res.status(200).json({
      success: true,
      message: 'Customization group updated successfully',
      group,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete customization group
// @route   DELETE /api/customizations/:id
// @access  Private/Admin
exports.deleteCustomizationGroup = async (req, res, next) => {
  try {
    const group = await CustomizationGroup.findByIdAndDelete(req.params.id);
    if (!group) {
      return res.status(404).json({ success: false, message: 'Customization group not found' });
    }

    await logAudit(req, 'DELETE', 'CustomizationGroup', { groupId: group._id, name: group.name });

    res.status(200).json({
      success: true,
      message: 'Customization group deleted successfully',
    });
  } catch (err) {
    next(err);
  }
};
