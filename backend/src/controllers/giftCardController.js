const crypto = require('crypto');
const GiftCard = require('../models/GiftCard');
const GiftCardTransaction = require('../models/GiftCardTransaction');
const GiftCardTaskProgress = require('../models/GiftCardTaskProgress');
const User = require('../models/User');
const logAudit = require('../middleware/auditLogger');
const { getTaskConfig, processOrderForGiftCardTask } = require('../services/giftCardTaskService');
const { sendGiftCardEmail } = require('../services/emailService');

// Helper to generate formatted gift card code
const generateGiftCode = () => {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `VNZ-${part1}-${part2}`;
};

// @desc    Check gift card balance
// @route   GET /api/gift-cards/balance/:code
// @access  Public
exports.checkGiftCardBalance = async (req, res, next) => {
  try {
    const { code } = req.params;
    const card = await GiftCard.findOne({ code: code.trim().toUpperCase() });

    if (!card) {
      return res.status(404).json({ success: false, message: 'Invalid gift card code' });
    }

    if (!card.isActive) {
      return res.status(400).json({ success: false, message: 'This gift card has been deactivated' });
    }

    if (new Date() > new Date(card.expiryDate)) {
      return res.status(400).json({ success: false, message: 'This gift card has expired' });
    }

    res.status(200).json({
      success: true,
      card: {
        code: card.code,
        balance: card.balance,
        initialAmount: card.initialAmount,
        minOrderAmount: card.minOrderAmount || 0,
        recipientName: card.recipientName,
        expiryDate: card.expiryDate,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get customer gift cards
// @route   GET /api/gift-cards/my
// @access  Private (Customer)
exports.getMyGiftCards = async (req, res, next) => {
  try {
    const cards = await GiftCard.find({
      $or: [{ customer: req.user._id }, { recipientEmail: req.user.email }],
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: cards.length,
      cards,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Issue gift card manually at cafe counter
// @route   POST /api/gift-cards/issue
// @access  Private/Admin/Staff
exports.issueGiftCard = async (req, res, next) => {
  try {
    const {
      amount,
      minOrderAmount,
      recipientName,
      recipientEmail,
      recipientPhone,
      personalMessage,
      customerEmail,
      validityDays,
      expiryDate: customExpiryDate,
      validityMonths,
    } = req.body;

    const initialAmount = Number(amount);
    if (!initialAmount || initialAmount < 50) {
      return res.status(400).json({ success: false, message: 'Gift card value must be at least ₹50' });
    }

    const parsedMinOrder = Math.max(0, Number(minOrderAmount) || 0);

    let customerId = null;
    if (customerEmail) {
      const u = await User.findOne({ email: customerEmail.toLowerCase() });
      if (u) customerId = u._id;
    }

    let expiryDate;
    if (customExpiryDate) {
      expiryDate = new Date(customExpiryDate);
      expiryDate.setHours(23, 59, 59, 999);
    } else if (Number(validityDays) > 0) {
      expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + Number(validityDays));
      expiryDate.setHours(23, 59, 59, 999);
    } else {
      const months = Number(validityMonths) || 12;
      expiryDate = new Date();
      expiryDate.setMonth(expiryDate.getMonth() + months);
    }

    const code = generateGiftCode();

    const giftCard = await GiftCard.create({
      code,
      initialAmount,
      balance: initialAmount,
      minOrderAmount: parsedMinOrder,
      customer: customerId,
      recipientName: recipientName || 'Valued Customer',
      recipientEmail: recipientEmail || '',
      recipientPhone: recipientPhone || '',
      personalMessage: personalMessage || 'Enjoy handcrafted moments at Venzo Cafe!',
      issuedBy: req.user._id,
      paymentCollectedAtCounter: true,
      expiryDate,
      isActive: true,
    });

    await GiftCardTransaction.create({
      giftCard: giftCard._id,
      type: 'ISSUED',
      amount: initialAmount,
      balanceAfter: initialAmount,
      notes: `Issued at cafe counter by ${req.user.fullName || req.user.email}`,
      processedBy: req.user._id,
    });

    await logAudit(req, 'ISSUE_GIFTCARD', 'GiftCard', {
      code: giftCard.code,
      amount: initialAmount,
      recipient: recipientName,
    });

    if (giftCard.recipientEmail) {
      await sendGiftCardEmail({
        toEmail: giftCard.recipientEmail,
        recipientName: giftCard.recipientName,
        code: giftCard.code,
        amount: giftCard.initialAmount,
        minOrderAmount: giftCard.minOrderAmount || 0,
        expiryDate: giftCard.expiryDate,
        personalMessage: giftCard.personalMessage,
      });
    }

    res.status(201).json({
      success: true,
      message: `Gift card ${giftCard.code} issued successfully! Counter payment collected.`,
      giftCard,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all gift cards (Admin)
// @route   GET /api/gift-cards
// @access  Private/Admin
exports.getAllGiftCards = async (req, res, next) => {
  try {
    const { search, isActive } = req.query;
    let query = {};

    if (isActive !== undefined) {
      query.isActive = isActive === 'true';
    }

    if (search) {
      query.$or = [
        { code: { $regex: search, $options: 'i' } },
        { recipientName: { $regex: search, $options: 'i' } },
        { recipientEmail: { $regex: search, $options: 'i' } },
      ];
    }

    const cards = await GiftCard.find(query)
      .populate('issuedBy', 'fullName email')
      .populate('customer', 'fullName email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: cards.length,
      cards,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get gift card transactions ledger
// @route   GET /api/gift-cards/:id/transactions
// @access  Private/Admin
exports.getGiftCardTransactions = async (req, res, next) => {
  try {
    const transactions = await GiftCardTransaction.find({ giftCard: req.params.id })
      .populate('order', 'orderNumber finalAmount')
      .populate('processedBy', 'fullName email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all 5-stage gift card tasks & config (Admin)
// @route   GET /api/gift-cards/tasks
// @access  Private/Admin/Staff
exports.getAllGiftCardTasks = async (req, res, next) => {
  try {
    const [config, tasks] = await Promise.all([
      getTaskConfig(),
      GiftCardTaskProgress.find()
        .populate('rewardGiftCard', 'code balance initialAmount minOrderAmount expiryDate')
        .sort({ updatedAt: -1 }),
    ]);

    res.status(200).json({
      success: true,
      config,
      tasks,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Manually log a bill toward a customer's 5-stage task by email (Admin)
// @route   POST /api/gift-cards/tasks/log
// @access  Private/Admin/Staff
exports.logTaskBillByEmail = async (req, res, next) => {
  try {
    const { email, billAmount, customerName } = req.body;
    if (!email || !billAmount) {
      return res.status(400).json({ success: false, message: 'Customer email and bill amount are required' });
    }

    const result = await processOrderForGiftCardTask({
      email,
      customerName,
      billAmount: Number(billAmount),
      orderNumber: 'COUNTER-VISIT',
      issuedByUserId: req.user._id,
    });

    if (!result.progressed) {
      return res.status(400).json({
        success: false,
        message: result.reason || 'Could not advance task stage',
        progress: result.progress,
      });
    }

    await logAudit(req, 'LOG_GIFTCARD_TASK', 'GiftCardTaskProgress', {
      email,
      billAmount,
      stageCompleted: result.stageCompleted,
      rewardIssued: Boolean(result.issuedCard),
    });

    res.status(200).json({
      success: true,
      message: result.issuedCard
        ? `Stage 5 completed! Discount gift card ${result.issuedCard.code} issued to ${email}.`
        : `Stage ${result.stageCompleted} of 5 completed for ${email}!`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Reset a customer's 5-stage task for a new cycle (Admin)
// @route   POST /api/gift-cards/tasks/:id/reset
// @access  Private/Admin
exports.resetGiftCardTask = async (req, res, next) => {
  try {
    const task = await GiftCardTaskProgress.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task record not found' });
    }

    task.currentStage = 0;
    task.completedStages = [];
    task.rewardIssued = false;
    task.rewardGiftCard = null;
    task.rewardCode = '';
    task.cycleCount = (task.cycleCount || 1) + 1;
    await task.save();

    await logAudit(req, 'RESET_GIFTCARD_TASK', 'GiftCardTaskProgress', { email: task.email });

    res.status(200).json({
      success: true,
      message: `Task reset for ${task.email} (Cycle #${task.cycleCount})`,
      task,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get current customer's 5-stage gift card task progress
// @route   GET /api/gift-cards/my-task
// @access  Private
exports.getMyGiftCardTask = async (req, res, next) => {
  try {
    const config = await getTaskConfig();
    const progress = await GiftCardTaskProgress.findOne({
      email: req.user.email.toLowerCase(),
    }).populate('rewardGiftCard', 'code balance initialAmount minOrderAmount expiryDate');

    res.status(200).json({
      success: true,
      config,
      progress: progress || {
        email: req.user.email.toLowerCase(),
        customerName: req.user.fullName,
        currentStage: 0,
        completedStages: [],
        rewardIssued: false,
        rewardCode: '',
      },
    });
  } catch (err) {
    next(err);
  }
};
