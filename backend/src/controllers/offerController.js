const Offer = require('../models/Offer');
const logAudit = require('../middleware/auditLogger');

// @desc    Get active offers (Customer)
// @route   GET /api/offers/active
// @access  Public
exports.getActiveOffers = async (req, res, next) => {
  try {
    const offers = await Offer.find({ isActive: true })
      .populate('applicableCategories', 'name')
      .populate('applicableItems', 'name price image')
      .sort({ isHappyHour: -1, createdAt: -1 });

    // Filter by date & time window
    const activeList = offers.filter((o) => o.isCurrentlyActive());

    res.status(200).json({
      success: true,
      count: activeList.length,
      offers: activeList,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Validate offer code for cart
// @route   POST /api/offers/validate
// @access  Public
exports.validateOfferCode = async (req, res, next) => {
  try {
    const { code, cartTotal } = req.body;

    if (!code) {
      return res.status(400).json({ success: false, message: 'Please provide an offer code' });
    }

    const offer = await Offer.findOne({ code: code.trim().toUpperCase(), isActive: true });

    if (!offer) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive promo code' });
    }

    if (!offer.isCurrentlyActive()) {
      return res.status(400).json({
        success: false,
        message: offer.isHappyHour
          ? `This is a Happy Hour offer valid between ${offer.dailyStartTime} and ${offer.dailyEndTime}`
          : 'This offer is not active at this time',
      });
    }

    const total = Number(cartTotal) || 0;
    if (total < offer.minOrderValue) {
      return res.status(400).json({
        success: false,
        message: `Minimum order amount of ₹${offer.minOrderValue} required for this offer`,
      });
    }

    let discount = 0;
    if (offer.discountType === 'PERCENTAGE') {
      discount = (total * offer.discountValue) / 100;
      if (offer.maxDiscountAmount) {
        discount = Math.min(discount, offer.maxDiscountAmount);
      }
    } else {
      discount = Math.min(offer.discountValue, total);
    }

    res.status(200).json({
      success: true,
      message: `Offer '${offer.title}' applied successfully!`,
      offer: {
        _id: offer._id,
        code: offer.code,
        title: offer.title,
        discountType: offer.discountType,
        discountValue: offer.discountValue,
        discountAmount: Math.round(discount),
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all offers (Admin)
// @route   GET /api/offers
// @access  Private/Admin
exports.getAllOffers = async (req, res, next) => {
  try {
    const offers = await Offer.find()
      .populate('applicableCategories', 'name')
      .populate('applicableItems', 'name price')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: offers.length,
      offers,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create offer / Happy Hours (Admin)
// @route   POST /api/offers
// @access  Private/Admin
exports.createOffer = async (req, res, next) => {
  try {
    const offer = await Offer.create(req.body);
    await logAudit(req, 'CREATE', 'Offer', { code: offer.code, title: offer.title });

    res.status(201).json({
      success: true,
      message: 'Offer created successfully',
      offer,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update offer (Admin)
// @route   PUT /api/offers/:id
// @access  Private/Admin
exports.updateOffer = async (req, res, next) => {
  try {
    const offer = await Offer.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!offer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    await logAudit(req, 'UPDATE', 'Offer', { code: offer.code });

    res.status(200).json({
      success: true,
      message: 'Offer updated successfully',
      offer,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete offer (Admin)
// @route   DELETE /api/offers/:id
// @access  Private/Admin
exports.deleteOffer = async (req, res, next) => {
  try {
    const offer = await Offer.findByIdAndDelete(req.params.id);
    if (!offer) {
      return res.status(404).json({ success: false, message: 'Offer not found' });
    }

    await logAudit(req, 'DELETE', 'Offer', { code: offer.code });

    res.status(200).json({
      success: true,
      message: 'Offer deleted successfully',
    });
  } catch (err) {
    next(err);
  }
};
