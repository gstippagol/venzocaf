const AuditLog = require('../models/AuditLog');

const logAudit = async (req, action, resource, details) => {
  try {
    const user = req.user ? req.user._id : null;
    const userEmail = req.user ? req.user.email : 'Anonymous/System';
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';

    await AuditLog.create({
      user,
      userEmail,
      action,
      resource,
      details,
      ipAddress,
    });
  } catch (err) {
    console.error('[Audit Log Error]', err.message);
  }
};

module.exports = logAudit;
