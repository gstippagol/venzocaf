const QRCode = require('qrcode');
const crypto = require('crypto');
const Table = require('../models/Table');
const Booking = require('../models/Booking');
const logAudit = require('../middleware/auditLogger');
const { emitEvent } = require('../services/socketService');

const getDayRange = (dateStr) => {
  const d = new Date(dateStr);
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const end = new Date(d);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

// Helper to generate QR data URL for table
const generateTableQRCode = async (tableToken, tableNumber) => {
  const clientUrl = process.env.CLIENT_URL || 'https://venzocafe.vercel.app';
  const orderUrl = `${clientUrl}/order?tableToken=${tableToken}`;
  return await QRCode.toDataURL(orderUrl, {
    width: 320,
    margin: 2,
    color: {
      dark: '#23120A', // Espresso dark
      light: '#FFFDF9', // Cream white
    },
  });
};

// @desc    Get all tables (with optional date & timeSlot seat availability)
// @route   GET /api/tables
// @access  Public (for reservation viewing) / Staff / Admin
exports.getTables = async (req, res, next) => {
  try {
    const { status, location, minCapacity, date, timeSlot } = req.query;
    let query = { isActive: true };

    if (status) query.status = status;
    if (location) query.location = location;
    if (minCapacity) query.capacity = { $gte: Number(minCapacity) };

    const tables = await Table.find(query).sort({ tableNumber: 1 }).lean();

    let bookedSeatsByTable = {};
    if (date && timeSlot) {
      const { start, end } = getDayRange(date);
      const activeBookings = await Booking.find({
        bookingDate: { $gte: start, $lte: end },
        timeSlot,
        status: { $in: ['Pending', 'Confirmed'] },
      }).select('table guestCount');

      bookedSeatsByTable = activeBookings.reduce((acc, b) => {
        const key = b.table.toString();
        acc[key] = (acc[key] || 0) + (b.guestCount || 0);
        return acc;
      }, {});
    }

    const enrichedTables = tables.map((t) => {
      const bookedSeats = bookedSeatsByTable[t._id.toString()] || 0;
      const remainingSeats = Math.max(0, t.capacity - bookedSeats);
      let slotStatus = 'Available';
      if (t.status === 'Maintenance') {
        slotStatus = 'Maintenance';
      } else if (remainingSeats === 0) {
        slotStatus = 'Booked';
      } else if (bookedSeats > 0) {
        slotStatus = 'Partially Booked';
      }

      return {
        ...t,
        bookedSeats,
        remainingSeats,
        slotStatus,
      };
    });

    res.status(200).json({
      success: true,
      count: enrichedTables.length,
      tables: enrichedTables,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single table
// @route   GET /api/tables/:id
// @access  Public
exports.getTable = async (req, res, next) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, table });
  } catch (err) {
    next(err);
  }
};

// @desc    Create table (with QR generation)
// @route   POST /api/tables
// @access  Private/Admin
exports.createTable = async (req, res, next) => {
  try {
    const { tableNumber, capacity, location } = req.body;

    const existing = await Table.findOne({ tableNumber });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Table number '${tableNumber}' already exists`,
      });
    }

    const qrCodeToken = 'vnz_' + crypto.randomBytes(10).toString('hex');
    const qrCodeDataUrl = await generateTableQRCode(qrCodeToken, tableNumber);

    const table = await Table.create({
      tableNumber,
      capacity,
      location: location || 'Main Hall',
      qrCodeToken,
      qrCodeDataUrl,
    });

    await logAudit(req, 'CREATE', 'Table', { tableNumber: table.tableNumber, capacity: table.capacity });
    emitEvent('tableUpdated', { tableId: table._id, tableNumber: table.tableNumber });

    res.status(201).json({
      success: true,
      message: 'Table created with unique QR token',
      table,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update table (preserves existing QR code unless explicitly regenerated)
// @route   PUT /api/tables/:id
// @access  Private/Admin
exports.updateTable = async (req, res, next) => {
  try {
    const { tableNumber, capacity, location, status } = req.body;
    const updates = {};
    if (tableNumber !== undefined) updates.tableNumber = tableNumber;
    if (capacity !== undefined) updates.capacity = capacity;
    if (location !== undefined) updates.location = location;
    if (status !== undefined) updates.status = status;

    const table = await Table.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    await logAudit(req, 'UPDATE', 'Table', { tableNumber: table.tableNumber });
    emitEvent('tableUpdated', { tableId: table._id, tableNumber: table.tableNumber });

    res.status(200).json({
      success: true,
      message: 'Table updated successfully',
      table,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update table status (Available, Occupied, Reserved, Maintenance)
// @route   PATCH /api/tables/:id/status
// @access  Private/Staff/Admin
exports.updateTableStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const table = await Table.findById(req.params.id);

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    table.status = status;
    await table.save();

    emitEvent('tableStatusUpdated', {
      tableId: table._id,
      tableNumber: table.tableNumber,
      status: table.status,
    });

    res.status(200).json({
      success: true,
      message: `Table ${table.tableNumber} status set to ${status}`,
      table,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Regenerate QR token for table (e.g. if compromised)
// @route   POST /api/tables/:id/regenerate-qr
// @access  Private/Admin
exports.regenerateQR = async (req, res, next) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    const newQrCodeToken = 'vnz_' + crypto.randomBytes(10).toString('hex');
    const newQrCodeDataUrl = await generateTableQRCode(newQrCodeToken, table.tableNumber);

    table.qrCodeToken = newQrCodeToken;
    table.qrCodeDataUrl = newQrCodeDataUrl;
    await table.save();

    await logAudit(req, 'REGENERATE_QR', 'Table', { tableNumber: table.tableNumber });

    res.status(200).json({
      success: true,
      message: 'New QR code generated successfully',
      table,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete table
// @route   DELETE /api/tables/:id
// @access  Private/Admin
exports.deleteTable = async (req, res, next) => {
  try {
    const table = await Table.findById(req.params.id);
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    table.isActive = false;
    await table.save();

    await logAudit(req, 'DEACTIVATE', 'Table', { tableNumber: table.tableNumber });

    res.status(200).json({
      success: true,
      message: 'Table deactivated successfully',
    });
  } catch (err) {
    next(err);
  }
};
