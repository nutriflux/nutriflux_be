const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const {
  cursorFilter,
  pageFromDocuments,
  parseLimit,
  parsePage,
} = require('../src/utils/pagination');

test('pagination clamps limits and validates page numbers', () => {
  assert.equal(parseLimit(undefined), 10);
  assert.equal(parseLimit('100'), 24);
  assert.equal(parseLimit('12'), 12);
  assert.equal(parsePage(undefined), 1);
  assert.equal(parsePage('3'), 3);
  assert.throws(() => parseLimit('0'), /positive integer/);
  assert.throws(() => parsePage('-1'), /positive integer/);
});

test('cursor pagination returns a stable next cursor only when needed', () => {
  const ids = [
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
    new mongoose.Types.ObjectId(),
  ];
  const page = pageFromDocuments(
    ids.map((_id) => ({ _id })),
    2
  );

  assert.equal(page.items.length, 2);
  assert.equal(page.pagination.hasMore, true);
  assert.equal(page.pagination.nextCursor, ids[1].toString());
  assert.deepEqual(cursorFilter(ids[1].toString()), {
    _id: { $lt: ids[1].toString() },
  });
  assert.throws(() => cursorFilter('not-an-id'), /Cursor/);
});
