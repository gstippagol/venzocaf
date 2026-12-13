const LoyaltyAccount = require('../models/LoyaltyAccount');
const LoyaltyTransaction = require('../models/LoyaltyTransaction');
const CafeSetting = require('../models/CafeSetting');
const logAudit = require('../middleware/auditLogger');

// @desc    Get current user loyalty account & history
// @route   GET /api/loyalty/my
// @access  Private (Customer)
exports.getMyLoyalty = async (req, res, next) => {
  try {
    let account = await LoyaltyAccount.findOne({ user: req.user._id });
    if (!account) {
      account = await LoyaltyAccount.create({
        user: req.user._id,
        pointsBalance: 0,
        lifetimePointsEarned: 0,
        tier: 'Bronze',
      });
    }

    const transactions = await LoyaltyTransaction.find({ user: req.user._id })
      .populate('order', 'orderNumber finalAmount')
      .sort({ createdAt: -1 })
      .limit(50);

    const settings = await CafeSetting.findOne();

    res.status(200).json({
      success: true,
      account,
      transactions,
      tierThresholds: settings?.loyaltyTiers || { silver: 500, gold: 1500, platinum: 3000 },
      pointsPerRupee: settings?.pointsPerRupee || 0.1,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all loyalty accounts & top customers (Admin)
// @route   GET /api/loyalty/all
// @access  Private/Admin
exports.getAllLoyaltyAccounts = async (req, res, next) => {
  try {
    const { tier, search } = req.query;
    let query = {};
    if (tier) query.tier = tier;

    const accounts = await LoyaltyAccount.find(query)
      .populate('user', 'fullName email mobileNumber profileImage')
      .sort({ lifetimePointsEarned: -1 });

    res.status(200).json({
      success: true,
      count: accounts.length,
      accounts,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Admin manual adjustment of loyalty points
// @route   POST /api/loyalty/adjust
// @access  Private/Admin
exports.adjustLoyaltyPoints = async (req, res, next) => {
  try {
    const { userId, pointsDelta, reason } = req.body;

    const delta = Number(pointsDelta);
    if (!delta || isNaN(delta)) {
      return res.status(400).json({ success: false, message: 'Valid points delta is required (+ or -)' });
    }

    let account = await LoyaltyAccount.findOne({ user: userId });
    if (!account) {
      account = await LoyaltyAccount.create({ user: userId });
    }

    if (account.pointsBalance + delta < 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot deduct more points than customer balance',
      });
    }

    account.pointsBalance += delta;
    if (delta > 0) {
      account.lifetimePointsEarned += delta;
    }

    const settings = await CafeSetting.findOne();
    account.updateTier(settings?.loyaltyTiers);
    await account.save();

    await LoyaltyTransaction.create({
      loyaltyAccount: account._id,
      user: userId,
      type: 'MANUAL_ADJUSTMENT',
      points: delta,
      balanceAfter: account.pointsBalance,
      description: reason || 'Manual adjustment by admin',
      adjustedBy: req.user._id,
    });

    await logAudit(req, 'ADJUST_POINTS', 'Loyalty', {
      userId,
      pointsDelta: delta,
      newBalance: account.pointsBalance,
      reason,
    });

    res.status(200).json({
      success: true,
      message: `Adjusted points by ${delta > 0 ? '+' + delta : delta}. New balance: ${account.pointsBalance} pts.`,
      account,
    });
  } catch (err) {
    next(err);
  }
};
