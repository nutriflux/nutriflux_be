const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ensureEmail,
  ensureNonNegativeNumber,
  ensureNumberBetween,
  ensurePositiveNumber,
  ensureString,
} = require('../src/utils/validation');

test('ensureEmail normalizes a valid email address', () => {
  assert.equal(ensureEmail('  TEST@Example.com  '), 'test@example.com');
});

test('ensureEmail rejects malformed addresses', () => {
  assert.throws(() => ensureEmail('not-an-email'), /valid email address/);
});

test('ensureString trims and enforces its configured length', () => {
  assert.equal(
    ensureString('  NutriFlux  ', 'name', { minLength: 2, maxLength: 60 }),
    'NutriFlux'
  );
  assert.throws(
    () => ensureString('x', 'name', { minLength: 2, maxLength: 60 }),
    /between 2 and 60/
  );
});

test('ensureNumberBetween rejects non-finite and out-of-range values', () => {
  assert.equal(ensureNumberBetween(80, 'weightKg', 30, 350), 80);
  assert.throws(
    () => ensureNumberBetween(Infinity, 'weightKg', 30, 350),
    /between 30 and 350/
  );
  assert.throws(
    () => ensureNumberBetween(10, 'weightKg', 30, 350),
    /between 30 and 350/
  );
});

test('positive and non-negative validators reject non-finite values', () => {
  assert.throws(() => ensurePositiveNumber(Infinity, 'quantity'), /positive/);
  assert.throws(
    () => ensureNonNegativeNumber(Infinity, 'calories'),
    /non-negative/
  );
});
