const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const DailyLog = require('../src/models/DailyLog');
const { buildSnapshotLogItem } = require('../src/utils/logItem');

const validItem = {
  name: '  Jabuka  ',
  quantity: 180,
  unitType: 'g',
  calories: 95.126,
  protein: 0.5,
  carbs: 25,
  fat: 0.3,
  isCustom: false,
};

test('buildSnapshotLogItem sanitizes a fallback catalog item', () => {
  assert.deepEqual(buildSnapshotLogItem(validItem), {
    itemType: 'snapshot',
    nameSnapshot: 'Jabuka',
    quantity: 180,
    unitType: 'g',
    calories: 95.13,
    protein: 0.5,
    carbs: 25,
    fat: 0.3,
    isCustom: false,
  });
});

test('buildSnapshotLogItem preserves the custom product flag', () => {
  assert.equal(
    buildSnapshotLogItem({ ...validItem, isCustom: true }).isCustom,
    true
  );
});

test('buildSnapshotLogItem rejects unsupported units and nutrition values', () => {
  assert.throws(
    () => buildSnapshotLogItem({ ...validItem, unitType: 'kg' }),
    /unitType/
  );
  assert.throws(
    () => buildSnapshotLogItem({ ...validItem, calories: -1 }),
    /calories/
  );
  assert.throws(
    () => buildSnapshotLogItem({ ...validItem, protein: Infinity }),
    /protein/
  );
});

test('DailyLog schema accepts snapshot items without a FoodProduct id', () => {
  const log = new DailyLog({
    user: new mongoose.Types.ObjectId(),
    date: new Date('2026-07-18T00:00:00.000Z'),
    meals: [
      {
        type: 'snack',
        items: [buildSnapshotLogItem(validItem)],
      },
    ],
  });

  assert.equal(log.validateSync(), undefined);
  assert.equal(log.meals[0].items[0].product, undefined);
});
