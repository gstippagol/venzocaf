const Review = require('../models/Review');
const logAudit = require('../middleware/auditLogger');

// @desc    Get approved customer reviews (Landing page & menu)
// @route   GET /api/reviews
// @access  Public
exports.getReviews = async (req, res, next) => {
  try {
    const reviews = await Review.find({ isApproved: true })
      .populate('menuItem', 'name')
      .sort({ createdAt: -1 })
      .limit(20);

    res.status(200).json({ success: true, count: reviews.length, reviews });
  } catch (err) {
    next(err);
  }
};

// @desc    Submit a review
// @route   POST /api/reviews
// @access  Private (Customer)
exports.submitReview = async (req, res, next) => {
  try {
    const { menuItemId, rating, comment } = req.body;

    if (!rating || !comment) {
      return res.status(400).json({ success: false, message: 'Please provide rating and comment' });
    }

    const review = await Review.create({
      customer: req.user._id,
      customerName: req.user.fullName,
      menuItem: menuItemId || null,
      rating: Number(rating),
      comment,
      isApproved: true,
    });

    res.status(201).json({
      success: true,
      message: 'Thank you for your feedback!',
      review,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Moderate review (Admin)
// @route   PATCH /api/reviews/:id/moderate
// @access  Private/Admin
exports.moderateReview = async (req, res, next) => {
  try {
    const { isApproved } = req.body;
    const review = await Review.findByIdAndUpdate(req.params.id, { isApproved }, { new: true });
    res.status(200).json({ success: true, review });
  } catch (err) {
    next(err);
  }
};
