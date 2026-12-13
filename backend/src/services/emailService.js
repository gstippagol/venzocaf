const nodemailer = require('nodemailer');
const CafeSetting = require('../models/CafeSetting');

const isEmailServiceEnabled = async () => {
  try {
    const settings = await CafeSetting.findOne().select('emailServiceEnabled').lean();
    return settings ? settings.emailServiceEnabled !== false : true;
  } catch (e) {
    return true;
  }
};

const createTransporter = () => {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT) || 587;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
  });
};

/**
 * Send a generated Gift Card to the recipient's email address.
 */
const sendGiftCardEmail = async ({
  toEmail,
  recipientName,
  code,
  amount,
  minOrderAmount = 0,
  expiryDate,
  personalMessage,
}) => {
  if (!toEmail) return { sent: false, reason: 'No recipient email provided' };

  const enabled = await isEmailServiceEnabled();
  if (!enabled) {
    return { sent: false, disabled: true, toEmail, code };
  }

  const transporter = createTransporter();
  const formattedExpiry = expiryDate ? new Date(expiryDate).toLocaleDateString() : '12 months';
  const minOrderNote =
    minOrderAmount > 0 ? `Minimum Order Required: ₹${minOrderAmount}` : 'No minimum order required';

  const subject = `🎁 Your VENZO CAFE Gift Card (${code}) — ₹${amount}`;
  const textBody = [
    `Hello ${recipientName || 'Valued Guest'},`,
    '',
    `Congratulations! You have received a VENZO CAFE Gift Card.`,
    `Gift Card Code: ${code}`,
    `Card Value: ₹${amount}`,
    `${minOrderNote}`,
    `Valid Until: ${formattedExpiry}`,
    personalMessage ? `Message: ${personalMessage}` : '',
    '',
    `Sign in with your email (${toEmail}) at VENZO CAFE to claim and apply this gift card at checkout.`,
    '',
    `Warm regards,`,
    `VENZO CAFE`,
  ]
    .filter(Boolean)
    .join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FFFDF9; border: 1px solid #E8DCCB; border-radius: 16px; color: #23120A;">
      <h2 style="margin: 0 0 8px; color: #23120A;">VENZO CAFE Gift Card</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #5C4438;">Hello ${recipientName || 'Valued Guest'},</p>
      <div style="background: #160B06; color: #FFFDF9; padding: 20px; border-radius: 12px; text-align: center; margin-bottom: 16px;">
        <div style="font-size: 11px; letter-spacing: 2px; color: #D4AF37; text-transform: uppercase;">Discount Gift Card</div>
        <div style="font-size: 26px; font-weight: bold; margin: 8px 0; font-family: monospace; color: #F4D06F;">${code}</div>
        <div style="font-size: 20px; font-weight: bold;">Value: ₹${amount}</div>
        <div style="font-size: 12px; color: #DFCBB5; margin-top: 6px;">${minOrderNote} • Expires ${formattedExpiry}</div>
      </div>
      ${personalMessage ? `<p style="font-size: 13px; font-style: italic; color: #5C4438;">"${personalMessage}"</p>` : ''}
      <p style="font-size: 12px; color: #6B5344;">Please sign in with <strong>${toEmail}</strong> when claiming this reward at checkout.</p>
    </div>
  `;

  if (!transporter) {
    console.log(`[EmailService] SMTP not configured in .env. Gift card ${code} (₹${amount}) queued/logged for ${toEmail}.`);
    return { sent: false, simulated: true, toEmail, code };
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    console.log(`[EmailService] Gift card ${code} sent to ${toEmail} (messageId: ${info.messageId})`);
    return { sent: true, messageId: info.messageId, toEmail, code };
  } catch (err) {
    console.error(`[EmailService] Failed to send gift card ${code} to ${toEmail}:`, err.message);
    return { sent: false, error: err.message, toEmail, code };
  }
};

/**
 * Send a 6-digit OTP email for registration or password reset.
 */
const sendOtpEmail = async ({ toEmail, otp, purpose }) => {
  if (!toEmail || !otp) return { sent: false, reason: 'Missing email or OTP' };

  const enabled = await isEmailServiceEnabled();
  if (!enabled) {
    return { sent: false, disabled: true, toEmail };
  }

  const transporter = createTransporter();
  const isReset = purpose === 'FORGOT_PASSWORD';
  const subject = isReset
    ? `🔐 VENZO CAFE Password Reset OTP: ${otp}`
    : `☕ VENZO CAFE Registration OTP: ${otp}`;

  const textBody = [
    `Hello,`,
    '',
    isReset
      ? `Use this 6-digit OTP to reset your VENZO CAFE password:`
      : `Use this 6-digit OTP to verify your email and complete your VENZO CAFE registration:`,
    '',
    `OTP: ${otp}`,
    '',
    `This code expires in 10 minutes. Do not share it with anyone.`,
    '',
    `VENZO CAFE`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #FFFDF9; border: 1px solid #E8DCCB; border-radius: 16px; color: #23120A;">
      <h2 style="margin: 0 0 8px; color: #23120A;">VENZO CAFE Verification</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #5C4438;">
        ${isReset ? 'Use this 6-digit OTP to reset your password:' : 'Use this 6-digit OTP to complete your registration:'}
      </p>
      <div style="background: #160B06; color: #F4D06F; padding: 18px; border-radius: 12px; text-align: center; font-size: 30px; font-weight: bold; letter-spacing: 8px; font-family: monospace; margin-bottom: 16px;">
        ${otp}
      </div>
      <p style="font-size: 12px; color: #6B5344;">This code is valid for 10 minutes. If you did not request this, you can safely ignore this email.</p>
    </div>
  `;

  if (!transporter) {
    console.log(`[EmailService] SMTP not configured. ${purpose} OTP for ${toEmail}: ${otp}`);
    return { sent: false, simulated: true, toEmail };
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    console.log(`[EmailService] ${purpose} OTP sent to ${toEmail} (messageId: ${info.messageId})`);
    return { sent: true, messageId: info.messageId, toEmail };
  } catch (err) {
    console.error(`[EmailService] Failed to send ${purpose} OTP to ${toEmail}:`, err.message);
    return { sent: false, error: err.message, toEmail };
  }
};

module.exports = { sendGiftCardEmail, sendOtpEmail };
