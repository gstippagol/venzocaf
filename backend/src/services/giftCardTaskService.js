const crypto = require('crypto');
const CafeSetting = require('../models/CafeSetting');
const GiftCard = require('../models/GiftCard');
const GiftCardTransaction = require('../models/GiftCardTransaction');
const GiftCardTaskProgress = require('../models/GiftCardTaskProgress');
const User = require('../models/User');
const { emitEvent } = require('./socketService');
const { sendGiftCardEmail } = require('./emailService');

const DEFAULT_STAGES = [200, 250, 350, 450, 600];

const generateGiftCode = () => {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `VNZ-${part1}-${part2}`;
};

const getTaskConfig = async () => {
  let settings = await CafeSetting.findOne();
  if (!settings) {
    settings = await CafeSetting.create({});
  }
  const cfg = settings.giftCardTaskConfig || {};
  const stages = Array.isArray(cfg.stages) && cfg.stages.length === 5 ? cfg.stages : DEFAULT_STAGES;
  return {
    enabled: cfg.enabled !== false,
    stages: stages.map((n) => Number(n) || 0),
    rewardAmount: Number(cfg.rewardAmount) || 250,
    rewardMinOrderAmount: Number(cfg.rewardMinOrderAmount) || 0,
    rewardValidityDays: Number(cfg.rewardValidityDays) || 0,
    rewardExpiryDate: cfg.rewardExpiryDate || null,
    rewardValidityMonths: Number(cfg.rewardValidityMonths) || 12,
  };
};

/**
 * Evaluate a customer's bill against their 5-stage Gift Card Task (tracked by email).
 */
const processOrderForGiftCardTask = async ({
  email,
  customerName,
  userId = null,
  billAmount,
  orderId = null,
  orderNumber = '',
  issuedByUserId = null,
}) => {
  if (!email || !billAmount || Number(billAmount) <= 0) return { progressed: false };

  const normalizedEmail = email.trim().toLowerCase();
  const config = await getTaskConfig();
  if (!config.enabled) return { progressed: false, reason: 'Task program disabled' };

  let linkedUserId = userId;
  let resolvedName = customerName || 'Customer';
  if (!linkedUserId) {
    const existingUser = await User.findOne({ email: normalizedEmail }).select('_id fullName');
    if (existingUser) {
      linkedUserId = existingUser._id;
      resolvedName = customerName || existingUser.fullName;
    }
  }

  let progress = await GiftCardTaskProgress.findOne({ email: normalizedEmail });
  if (!progress) {
    progress = await GiftCardTaskProgress.create({
      email: normalizedEmail,
      user: linkedUserId,
      customerName: resolvedName,
      currentStage: 0,
      completedStages: [],
    });
  } else {
    if (linkedUserId && !progress.user) progress.user = linkedUserId;
    if (resolvedName && progress.customerName === 'Customer') progress.customerName = resolvedName;
  }

  if (progress.rewardIssued || progress.currentStage >= 5) {
    return { progressed: false, reason: 'All 5 stages already completed', progress };
  }

  if (orderId && progress.completedStages.some((s) => s.orderId && s.orderId.toString() === orderId.toString())) {
    return { progressed: false, reason: 'Order already counted', progress };
  }

  const nextStageNum = progress.currentStage + 1;
  const targetAmount = config.stages[progress.currentStage];

  if (Number(billAmount) < targetAmount) {
    return {
      progressed: false,
      reason: `Bill ₹${billAmount} is below Stage ${nextStageNum} target (₹${targetAmount})`,
      progress,
    };
  }

  progress.currentStage = nextStageNum;
  progress.completedStages.push({
    stage: nextStageNum,
    targetAmount,
    billAmount: Number(billAmount),
    orderId,
    orderNumber,
    completedAt: new Date(),
  });

  let issuedCard = null;
  if (progress.currentStage === 5 && !progress.rewardIssued) {
    let expiryDate;
    if (config.rewardExpiryDate) {
      expiryDate = new Date(config.rewardExpiryDate);
      expiryDate.setHours(23, 59, 59, 999);
    } else if (config.rewardValidityDays > 0) {
      expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + config.rewardValidityDays);
      expiryDate.setHours(23, 59, 59, 999);
    } else {
      expiryDate = new Date();
      expiryDate.setMonth(expiryDate.getMonth() + config.rewardValidityMonths);
    }

    let issuerId = issuedByUserId || linkedUserId;
    if (!issuerId) {
      const adminFallback = await User.findOne({ role: 'admin' }).select('_id');
      issuerId = adminFallback?._id || null;
    }

    if (issuerId) {
      const code = generateGiftCode();
      issuedCard = await GiftCard.create({
        code,
        initialAmount: config.rewardAmount,
        balance: config.rewardAmount,
        minOrderAmount: config.rewardMinOrderAmount,
        customer: linkedUserId,
        recipientName: progress.customerName || 'Valued Customer',
        recipientEmail: normalizedEmail,
        personalMessage: 'Congratulations! Completed 5-Stage Cafe Visit Task!',
        issuedBy: issuerId,
        paymentCollectedAtCounter: true,
        expiryDate,
        isActive: true,
      });

      await GiftCardTransaction.create({
        giftCard: issuedCard._id,
        type: 'ISSUED',
        amount: config.rewardAmount,
        balanceAfter: config.rewardAmount,
        notes: `Auto-issued upon completing 5-Stage Gift Card Task (${normalizedEmail})`,
        processedBy: issuerId,
      });

      progress.rewardIssued = true;
      progress.rewardGiftCard = issuedCard._id;
      progress.rewardCode = issuedCard.code;

      await sendGiftCardEmail({
        toEmail: normalizedEmail,
        recipientName: progress.customerName,
        code: issuedCard.code,
        amount: config.rewardAmount,
        minOrderAmount: config.rewardMinOrderAmount,
        expiryDate,
        personalMessage: 'Congratulations! You completed all 5 stages of the Venzo Cafe Gift Card Task!',
      });
    }
  }

  await progress.save();
  emitEvent('taskProgressUpdated', {
    email: progress.email,
    currentStage: progress.currentStage,
    rewardIssued: progress.rewardIssued,
    rewardCode: progress.rewardCode,
  });

  return {
    progressed: true,
    stageCompleted: nextStageNum,
    issuedCard,
    progress,
  };
};

module.exports = {
  getTaskConfig,
  processOrderForGiftCardTask,
};
