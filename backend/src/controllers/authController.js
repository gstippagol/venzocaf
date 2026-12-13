const User = require('../models/User');
const LoyaltyAccount = require('../models/LoyaltyAccount');
const EmailOtp = require('../models/EmailOtp');
const CafeSetting = require('../models/CafeSetting');
const logAudit = require('../middleware/auditLogger');
const { sendOtpEmail } = require('../services/emailService');

const generateSixDigitOtp = () => String(Math.floor(100000 + Math.random() * 900000));

const isEmailOtpEnabled = async () => {
  const settings = await CafeSetting.findOne().select('emailServiceEnabled').lean();
  return settings ? settings.emailServiceEnabled !== false : true;
};

// @desc    Send 6-digit OTP for registration
// @route   POST /api/auth/send-register-otp
// @access  Public
exports.sendRegisterOtp = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email address already exists',
      });
    }

    const otpEnabled = await isEmailOtpEnabled();
    if (!otpEnabled) {
      return res.status(200).json({
        success: true,
        otpRequired: false,
        message: 'Email SMTP service is OFF. You can complete registration directly.',
      });
    }

    const otp = generateSixDigitOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await EmailOtp.deleteMany({ email, purpose: 'REGISTER' });
    await EmailOtp.create({ email, otp, purpose: 'REGISTER', expiresAt });

    const emailResult = await sendOtpEmail({ toEmail: email, otp, purpose: 'REGISTER' });
    if (!emailResult.sent) {
      return res.status(500).json({
        success: false,
        message: emailResult.simulated
          ? 'Email service is not configured (missing SMTP_USER or SMTP_PASS in backend .env).'
          : `Failed to send OTP email: ${emailResult.error || 'SMTP error'}`,
      });
    }

    res.status(200).json({
      success: true,
      message: `A 6-digit verification OTP has been sent to ${email}`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Register new customer (requires 6-digit email OTP when emailServiceEnabled is ON)
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res, next) => {
  try {
    const { fullName, email, mobileNumber, password, otp } = req.body;
    const otpEnabled = await isEmailOtpEnabled();

    if (!fullName || !email || !mobileNumber || !password || (otpEnabled && !otp)) {
      return res.status(400).json({
        success: false,
        message: otpEnabled
          ? 'Please provide all required fields including the 6-digit email OTP'
          : 'Please provide all required fields (fullName, email, mobileNumber, password)',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check if user already exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email address already exists',
      });
    }

    if (otpEnabled) {
      const trimmedOtp = String(otp).trim();
      if (!/^\d{6}$/.test(trimmedOtp)) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid 6-digit OTP',
        });
      }

      // Verify 6-digit OTP
      const otpRecord = await EmailOtp.findOne({
        email: normalizedEmail,
        purpose: 'REGISTER',
        otp: trimmedOtp,
        expiresAt: { $gt: new Date() },
      });

      if (!otpRecord) {
        return res.status(400).json({
          success: false,
          message: 'Invalid or expired 6-digit OTP. Please request a new OTP.',
        });
      }

      await EmailOtp.deleteMany({ email: normalizedEmail, purpose: 'REGISTER' });
    }

    // Always create as customer from public registration
    const user = await User.create({
      fullName,
      email: normalizedEmail,
      mobileNumber,
      password,
      role: 'customer',
    });

    // Initialize Loyalty Account automatically
    await LoyaltyAccount.create({
      user: user._id,
      pointsBalance: 0,
      lifetimePointsEarned: 0,
      tier: 'Bronze',
    });

    const token = user.getSignedJwtToken();

    res.status(201).json({
      success: true,
      message: 'Registration successful! Welcome to VENZO CAFE.',
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        role: user.role,
        profileImage: user.profileImage,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (user.accountStatus === 'blocked') {
      return res.status(403).json({
        success: false,
        message: 'Your account is temporarily blocked. Please contact cafe support.',
      });
    }

    if (user.accountStatus === 'deleted') {
      return res.status(403).json({
        success: false,
        message: 'This account has been deleted.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = user.getSignedJwtToken();

    res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        role: user.role,
        profileImage: user.profileImage,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    const loyalty = await LoyaltyAccount.findOne({ user: req.user.id });

    res.status(200).json({
      success: true,
      user,
      loyalty: loyalty || { pointsBalance: 0, tier: 'Bronze' },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
exports.updateProfile = async (req, res, next) => {
  try {
    const { fullName, mobileNumber, profileImage } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (fullName) user.fullName = fullName;
    if (mobileNumber) user.mobileNumber = mobileNumber;
    if (profileImage) user.profileImage = profileImage;

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Change password
// @route   PUT /api/auth/change-password
// @access  Private
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user.id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password does not match',
      });
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Send 6-digit OTP for forgot password
// @route   POST /api/auth/forgot-password/send-otp
// @access  Public
exports.sendForgotPasswordOtp = async (req, res, next) => {
  try {
    const otpEnabled = await isEmailOtpEnabled();
    if (!otpEnabled) {
      return res.status(400).json({
        success: false,
        message: 'Email SMTP service is currently turned OFF. Please contact the cafe admin to reset your password.',
      });
    }

    const email = (req.body.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email address',
      });
    }

    const otp = generateSixDigitOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await EmailOtp.deleteMany({ email, purpose: 'FORGOT_PASSWORD' });
    await EmailOtp.create({ email, otp, purpose: 'FORGOT_PASSWORD', expiresAt });

    const emailResult = await sendOtpEmail({ toEmail: email, otp, purpose: 'FORGOT_PASSWORD' });
    if (!emailResult.sent) {
      return res.status(500).json({
        success: false,
        message: emailResult.simulated
          ? 'Email service is not configured (missing SMTP_USER or SMTP_PASS in backend .env).'
          : `Failed to send OTP email: ${emailResult.error || 'SMTP error'}`,
      });
    }

    res.status(200).json({
      success: true,
      message: `A 6-digit password reset OTP has been sent to ${email}`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Reset password using 6-digit email OTP
// @route   POST /api/auth/forgot-password/reset
// @access  Public
exports.resetPasswordWithOtp = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const otp = String(req.body.otp || '').trim();
    const newPassword = req.body.newPassword || '';

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email, 6-digit OTP, and new password are required',
      });
    }

    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 6-digit OTP' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters',
      });
    }

    const otpRecord = await EmailOtp.findOne({
      email,
      purpose: 'FORGOT_PASSWORD',
      otp,
      expiresAt: { $gt: new Date() },
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired 6-digit OTP',
      });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    user.password = newPassword;
    await user.save();

    await EmailOtp.deleteMany({ email, purpose: 'FORGOT_PASSWORD' });

    res.status(200).json({
      success: true,
      message: 'Password reset successful! You can now sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
};
