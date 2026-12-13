const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cloudinary = require('../config/cloudinary');

// Ensure uploads folder exists for local storage fallback
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'venzo-' + uniqueSuffix + path.extname(file.originalname));
  },
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Please upload an image file (jpeg, jpg, png, webp).'), false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter,
});

// Helper to handle Cloudinary upload if configured, else return local URL
const uploadToCloudinaryOrLocal = async (file) => {
  if (!file) return null;

  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: 'venzo-cafe',
      });
      // Optionally remove local file
      fs.unlink(file.path, () => {});
      return result.secure_url;
    } catch (err) {
      console.warn('[Cloudinary Upload Failed, using local file]:', err.message);
      return `/uploads/${file.filename}`;
    }
  }

  // Fallback to local server static path
  return `/uploads/${file.filename}`;
};

module.exports = {
  upload,
  uploadToCloudinaryOrLocal,
};
