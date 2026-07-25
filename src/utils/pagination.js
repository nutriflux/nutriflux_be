const mongoose = require('mongoose');
const { createError } = require('./validation');

const parseLimit = (value, { defaultValue = 10, max = 24 } = {}) => {
  if (value === undefined) {
    return defaultValue;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw createError('limit must be a positive integer', 400);
  }

  return Math.min(parsed, max);
};

const cursorFilter = (cursor) => {
  if (!cursor) {
    return {};
  }
  if (!mongoose.isValidObjectId(cursor)) {
    throw createError('Cursor nije ispravan.', 400);
  }

  return { _id: { $lt: cursor } };
};

const pageFromDocuments = (documents, limit) => {
  const hasMore = documents.length > limit;
  const items = hasMore ? documents.slice(0, limit) : documents;

  return {
    items,
    pagination: {
      limit,
      hasMore,
      nextCursor: hasMore ? items[items.length - 1]._id.toString() : null,
    },
  };
};

const parsePage = (value) => {
  if (value === undefined) {
    return 1;
  }
  const page = Number.parseInt(value, 10);
  if (!Number.isFinite(page) || page < 1) {
    throw createError('page must be a positive integer', 400);
  }
  return page;
};

module.exports = { cursorFilter, pageFromDocuments, parseLimit, parsePage };
