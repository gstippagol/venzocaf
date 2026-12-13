const LoyaltyAccount = require('../models/LoyaltyAccount');
const LoyaltyTransaction = require('../models/LoyaltyTransaction');
const CafeSetting = require('../models/CafeSetting');
const Notification = require('../models/Notification');
const { emitEvent } = require('./socketService');

/**
 * Award loyalty points upon verified payment collection
 */
const awardLoyaltyPoints = async (order) => {
  // Only registered customers can earn loyalty points
  if (!order.customer) return null;
  if (order.loyaltyPointsEarned > 0) return null; // already awarded
  if (order.paymentStatus !== 'PAID') return null; // must be paid

  const settings = await CafeSetting.findOne();
  const pointsPerRupee = settings?.pointsPerRupee || 0.1; // 1 pt per 10 rupees default

  // Calculate points on final collected amount
  const pointsToAward = Math.floor(order.finalAmount * pointsPerRupee);
  if (pointsToAward <= 0) return null;

  let account = await LoyaltyAccount.findOne({ user: order.customer });
  if (!account) {
    account = await LoyaltyAccount.create({
      user: order.customer,
      pointsBalance: 0,
      lifetimePointsEarned: 0,
      tier: 'Bronze',
    });
  }

  const prevTier = account.tier;
  account.pointsBalance += pointsToAward;
  account.lifetimePointsEarned += pointsToAward;
  account.updateTier(settings?.loyaltyTiers);
  await account.save();

  // Record transaction
  await LoyaltyTransaction.create({
    loyaltyAccount: account._id,
    user: order.customer,
    type: 'EARNED',
    points: pointsToAward,
    balanceAfter: account.pointsBalance,
    order: order._id,
    description: `Earned ${pointsToAward} Venzo Points on Order #${order.orderNumber}`,
  });

  // Update order record
  order.loyaltyPointsEarned = pointsToAward;
  await order.save();

  // Send in-app notification
  await Notification.create({
    recipient: order.customer,
    roleTarget: 'customer',
    title: 'Venzo Points Earned!',
    message: `You earned ${pointsToAward} loyalty points from your order #${order.orderNumber}. New balance: ${account.pointsBalance} pts.`,
    type: 'LOYALTY',
    link: '/dashboard/rewards',
  });

  if (account.tier !== prevTier) {
    await Notification.create({
      recipient: order.customer,
      roleTarget: 'customer',
      title: '🎉 Tier Upgraded!',
      message: `Congratulations! You have reached ${account.tier} tier in VENZO REWARDS.`,
      type: 'LOYALTY',
      link: '/dashboard/rewards',
    });
  }

  emitEvent('loyaltyUpdated', {
    userId: order.customer,
    pointsBalance: account.pointsBalance,
    tier: account.tier,
  });

  return { pointsToAward, newBalance: account.pointsBalance, tier: account.tier };
};

/**
 * Reverse loyalty points upon order refund
 */
const reverseLoyaltyPoints = async (order, refundedByUser = null) => {
  if (!order.customer || order.loyaltyPointsEarned <= 0) return null;

  let account = await LoyaltyAccount.findOne({ user: order.customer });
  if (!account) return null;

  const pointsToReverse = order.loyaltyPointsEarned;
  account.pointsBalance = Math.max(0, account.pointsBalance - pointsToReverse);
  await account.save();

  await LoyaltyTransaction.create({
    loyaltyAccount: account._id,
    user: order.customer,
    type: 'REVERSED',
    points: -pointsToReverse,
    balanceAfter: account.pointsBalance,
    order: order._id,
    description: `Reversed ${pointsToReverse} points due to refund on Order #${order.orderNumber}`,
    adjustedBy: refundedByUser ? refundedByUser._id : null,
  });

  await Notification.create({
    recipient: order.customer,
    roleTarget: 'customer',
    title: 'Points Adjusted for Refund',
    message: `${pointsToReverse} points were deducted following refund of Order #${order.orderNumber}.`,
    type: 'LOYALTY',
    link: '/dashboard/rewards',
  });

  return { reversed: pointsToReverse, balance: account.pointsBalance };
};

module.exports = {
  awardLoyaltyPoints,
  reverseLoyaltyPoints,
};
