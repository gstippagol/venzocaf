const mongoose = require('mongoose');
const MenuItem = require('../models/MenuItem');
const Category = require('../models/Category');
const logAudit = require('../middleware/auditLogger');
const { uploadToCloudinaryOrLocal } = require('../middleware/upload');

// @desc    Get all menu items (with search, category, veg, sort)
// @route   GET /api/menu
// @access  Public
exports.getMenuItems = async (req, res, next) => {
  try {
    const {
      category,
      search,
      isVegetarian,
      isFeatured,
      isPopular,
      minPrice,
      maxPrice,
      sort,
      includeUnavailable,
    } = req.query;

    let query = {};

    if (includeUnavailable !== 'true') {
      query.isAvailable = true;
    }

    if (category) {
      if (mongoose.Types.ObjectId.isValid(category)) {
        query.category = category;
      } else {
        const foundCategory = await Category.findOne({
          $or: [
            { name: { $regex: `^${category}$`, $options: 'i' } },
            { slug: category.toLowerCase() },
          ],
        });
        if (foundCategory) {
          query.category = foundCategory._id;
        } else {
          query.category = new mongoose.Types.ObjectId(); // No matches
        }
      }
    }

    if (isVegetarian !== undefined && isVegetarian !== '') {
      query.isVegetarian = isVegetarian === 'true';
    }

    if (isFeatured !== undefined && isFeatured !== '') {
      query.isFeatured = isFeatured === 'true';
    }

    if (isPopular !== undefined && isPopular !== '') {
      query.isPopular = isPopular === 'true';
    }

    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    let sortOption = { createdAt: -1 };
    if (sort === 'price-asc') sortOption = { price: 1 };
    else if (sort === 'price-desc') sortOption = { price: -1 };
    else if (sort === 'popularity') sortOption = { isPopular: -1, price: -1 };
    else if (sort === 'name') sortOption = { name: 1 };

    const items = await MenuItem.find(query)
      .populate('category', 'name slug')
      .populate('customizationGroups')
      .sort(sortOption);

    res.status(200).json({
      success: true,
      count: items.length,
      items,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single menu item
// @route   GET /api/menu/:id
// @access  Public
exports.getMenuItem = async (req, res, next) => {
  try {
    const item = await MenuItem.findById(req.params.id)
      .populate('category', 'name slug')
      .populate('customizationGroups');

    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    res.status(200).json({
      success: true,
      item,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Create menu item
// @route   POST /api/menu
// @access  Private/Admin
exports.createMenuItem = async (req, res, next) => {
  try {
    let image = req.body.image;
    if (req.file) {
      image = await uploadToCloudinaryOrLocal(req.file);
    }

    let customizationGroups = req.body.customizationGroups;
    if (typeof customizationGroups === 'string') {
      try {
        customizationGroups = JSON.parse(customizationGroups);
      } catch (e) {
        customizationGroups = [];
      }
    }

    const item = await MenuItem.create({
      ...req.body,
      image: image || req.body.image,
      customizationGroups: customizationGroups || [],
    });

    await logAudit(req, 'CREATE', 'MenuItem', { itemId: item._id, name: item.name });

    res.status(201).json({
      success: true,
      message: 'Menu item created successfully',
      item,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update menu item
// @route   PUT /api/menu/:id
// @access  Private/Admin
exports.updateMenuItem = async (req, res, next) => {
  try {
    let item = await MenuItem.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    let updateData = { ...req.body };
    if (req.file) {
      updateData.image = await uploadToCloudinaryOrLocal(req.file);
    }

    if (typeof updateData.customizationGroups === 'string') {
      try {
        updateData.customizationGroups = JSON.parse(updateData.customizationGroups);
      } catch (e) {
        delete updateData.customizationGroups;
      }
    }

    item = await MenuItem.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).populate('category customizationGroups');

    await logAudit(req, 'UPDATE', 'MenuItem', { itemId: item._id, name: item.name });

    res.status(200).json({
      success: true,
      message: 'Menu item updated successfully',
      item,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete menu item
// @route   DELETE /api/menu/:id
// @access  Private/Admin
exports.deleteMenuItem = async (req, res, next) => {
  try {
    const item = await MenuItem.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    await MenuItem.findByIdAndDelete(req.params.id);
    await logAudit(req, 'DELETE', 'MenuItem', { itemId: item._id, name: item.name });

    res.status(200).json({
      success: true,
      message: 'Menu item deleted successfully',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Toggle item availability
// @route   PATCH /api/menu/:id/toggle-availability
// @access  Private/Staff/Admin
exports.toggleAvailability = async (req, res, next) => {
  try {
    const item = await MenuItem.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    item.isAvailable = !item.isAvailable;
    await item.save();

    res.status(200).json({
      success: true,
      message: `Item availability set to ${item.isAvailable ? 'Available' : 'Unavailable'}`,
      isAvailable: item.isAvailable,
    });
  } catch (err) {
    next(err);
  }
};
