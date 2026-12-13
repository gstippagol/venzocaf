const User = require('../models/User');
const logAudit = require('../middleware/auditLogger');

// @desc    Get all users (Admin only)
// @route   GET /api/users
// @access  Private/Admin
exports.getUsers = async (req, res, next) => {
  try {
    const { role, status, search } = req.query;
    let query = {};

    if (role) query.role = role;
    if (status) {
      query.accountStatus = status;
    } else {
      query.accountStatus = { $ne: 'deleted' };
    }
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { mobileNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(query).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: users.length,
      users,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create staff/admin account
// @route   POST /api/users
// @access  Private/Admin
exports.createUser = async (req, res, next) => {
  try {
    const { fullName, email, mobileNumber, password, role } = req.body;
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (!fullName || !normalizedEmail || !mobileNumber || !password) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email, mobile number, and password are required',
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    const user = await User.create({
      fullName,
      email: normalizedEmail,
      mobileNumber,
      password,
      role: ['admin', 'staff', 'customer'].includes(role) ? role : 'customer',
    });

    await logAudit(req, 'CREATE', 'User', { userId: user._id, role: user.role, email: user.email });

    res.status(201).json({
      success: true,
      message: `${user.role.toUpperCase()} account created successfully`,
      user,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update user status (block/unblock)
// @route   PATCH /api/users/:id/status
// @access  Private/Admin
exports.updateUserStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Prevent blocking the only admin
    if (user.role === 'admin' && status === 'blocked') {
      const adminCount = await User.countDocuments({ role: 'admin', accountStatus: 'active' });
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Cannot block the last active administrator',
        });
      }
    }

    user.accountStatus = status;
    await user.save();

    await logAudit(req, 'UPDATE_STATUS', 'User', { userId: user._id, newStatus: status });

    res.status(200).json({
      success: true,
      message: `User status changed to ${status}`,
      user,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Soft delete user
// @route   DELETE /api/users/:id
// @access  Private/Admin
exports.deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin', accountStatus: 'active' });
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete the last active administrator',
        });
      }
    }

    // Soft delete preserves financial & order history
    user.accountStatus = 'deleted';
    await user.save();

    await logAudit(req, 'DELETE', 'User', { userId: user._id, email: user.email });

    res.status(200).json({
      success: true,
      message: 'User account deactivated safely',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Reset user password (Admin)
// @route   PATCH /api/users/:id/reset-password
// @access  Private/Admin
exports.resetUserPassword = async (req, res, next) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters',
      });
    }

    const user = await User.findById(req.params.id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.password = newPassword;
    await user.save();

    await logAudit(req, 'RESET_PASSWORD', 'User', { userId: user._id, email: user.email });

    res.status(200).json({
      success: true,
      message: `Password reset successfully for ${user.email}`,
    });
  } catch (err) {
    next(err);
  }
};
