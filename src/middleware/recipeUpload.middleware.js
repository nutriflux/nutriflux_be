const multer = require('multer');
const { createError } = require('../utils/validation');

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const recipeImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 20,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedImageTypes.has(file.mimetype)) {
      return callback(
        createError('Slika mora biti JPEG, PNG ili WebP format.', 400)
      );
    }
    return callback(null, true);
  },
});

module.exports = { recipeImageUpload };
