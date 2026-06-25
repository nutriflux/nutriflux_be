const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const requireFields = (body, fields) => {
  const missingFields = fields.filter((field) => {
    const value = body[field];
    return value === undefined || value === null || value === '';
  });

  if (missingFields.length > 0) {
    throw createError(`Missing required fields: ${missingFields.join(', ')}`, 400);
  }
};

const ensurePositiveNumber = (value, fieldName) => {
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    throw createError(`${fieldName} must be a positive number`, 400);
  }
};

const ensureNonNegativeNumber = (value, fieldName) => {
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
    throw createError(`${fieldName} must be a non-negative number`, 400);
  }
};

module.exports = {
  createError,
  ensureNonNegativeNumber,
  ensurePositiveNumber,
  requireFields,
};
