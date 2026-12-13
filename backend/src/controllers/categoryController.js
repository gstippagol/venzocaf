const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');
const logAudit = require('../middleware/auditLogger');
const { uploadToCloudinaryOrLocal } = require('../middleware/upload');

// @desc    Get all categories
// @route   GET /api/categories
// @access  Public
exports.getCategories = async (req, res, next) => {
  try {
    const { includeInactive } = req.query;
    let query = {};
    if (includeInactive !== 'true') {
      query.isActive = true;
    }

    const categories = await Category.find(query).sort({ displayOrder: 1, createdAt: 1 });

    res.status(200).json({
      success: true,
      count: categories.length,
      categories,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create new category
// @route   POST /api/categories
// @access  Private/Admin
exports.createCategory = async (req, res, next) => {
  try {
    const { name, description, displayOrder } = req.body;
    let image = req.body.image;

    if (req.file) {
      image = await uploadToCloudinaryOrLocal(req.file);
    }

    const category = await Category.create({
      name,
      description,
      displayOrder: displayOrder || 0,
      image: image || undefined,
    });

    await logAudit(req, 'CREATE', 'Category', { categoryId: category._id, name: category.name });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      category,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update category
// @route   PUT /api/categories/:id
// @access  Private/Admin
exports.updateCategory = async (req, res, next) => {
  try {
    let category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    if (req.file) {
      req.body.image = await uploadToCloudinaryOrLocal(req.file);
    }

    category = await Category.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    await logAudit(req, 'UPDATE', 'Category', { categoryId: category._id, name: category.name });

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      category,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete category
// @route   DELETE /api/categories/:id
// @access  Private/Admin
exports.deleteCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    // Check if items belong to this category
    const itemCount = await MenuItem.countDocuments({ category: category._id });
    if (itemCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete category. There are ${itemCount} menu items assigned to it. Please reassign them first.`,
      });
    }

    await Category.findByIdAndDelete(req.params.id);
    await logAudit(req, 'DELETE', 'Category', { categoryId: category._id, name: category.name });

    res.status(200).json({
      success: true,
      message: 'Category deleted successfully',
    });
  } catch (err) {
    next(err);
  }
};
