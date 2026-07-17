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
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw createError(`${fieldName} must be a positive number`, 400);
  }
};

const ensureNonNegativeNumber = (value, fieldName) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw createError(`${fieldName} must be a non-negative number`, 400);
  }
};

const ensureString = (
  value,
  fieldName,
  { minLength = 1, maxLength = 255 } = {}
) => {
  if (typeof value !== 'string') {
    throw createError(`${fieldName} must be a string`, 400);
  }

  const normalizedValue = value.trim();

  if (
    normalizedValue.length < minLength ||
    normalizedValue.length > maxLength
  ) {
    throw createError(
      `${fieldName} must be between ${minLength} and ${maxLength} characters`,
      400
    );
  }

  return normalizedValue;
};

const ensureEmail = (value) => {
  const email = ensureString(value, 'email', {
    minLength: 3,
    maxLength: 254,
  }).toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createError('email must be a valid email address', 400);
  }

  return email;
};

const ensureNumberBetween = (value, fieldName, min, max) => {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  ) {
    throw createError(`${fieldName} must be between ${min} and ${max}`, 400);
  }

  return value;
};

const ensureOneOf = (value, fieldName, allowedValues) => {
  if (!allowedValues.includes(value)) {
    throw createError(
      `${fieldName} must be one of: ${allowedValues.join(', ')}`,
      400
    );
  }

  return value;
};

module.exports = {
  createError,
  ensureEmail,
  ensureNonNegativeNumber,
  ensureNumberBetween,
  ensureOneOf,
  ensurePositiveNumber,
  ensureString,
  requireFields,
};
