const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const DailyLog = require('../src/models/DailyLog');
const { replaceMealItemsInLog } = require('../src/controllers/log.controller');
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

test('replaceMealItemsInLog replaces one meal and recalculates daily totals', () => {
  const log = new DailyLog({
    user: new mongoose.Types.ObjectId(),
    date: new Date('2026-07-18T00:00:00.000Z'),
    meals: [
      {
        type: 'breakfast',
        items: [buildSnapshotLogItem(validItem)],
      },
      {
        type: 'dinner',
        items: [
          buildSnapshotLogItem({
            ...validItem,
            name: 'Banana',
            calories: 89,
          }),
        ],
      },
    ],
  });
  const replacement = buildSnapshotLogItem({
    ...validItem,
    name: 'Zobene pahuljice',
    calories: 380,
    protein: 13.2,
    carbs: 67.7,
    fat: 6.5,
  });

  replaceMealItemsInLog(log, 'breakfast', [replacement]);

  assert.equal(log.meals.length, 2);
  assert.equal(log.meals[0].items[0].nameSnapshot, 'Zobene pahuljice');
  assert.equal(log.meals[1].items[0].nameSnapshot, 'Banana');
  assert.equal(log.totalCalories, 469);
});

test('replaceMealItemsInLog removes an emptied meal and keeps other meals', () => {
  const log = new DailyLog({
    user: new mongoose.Types.ObjectId(),
    date: new Date('2026-07-18T00:00:00.000Z'),
    meals: [
      { type: 'breakfast', items: [buildSnapshotLogItem(validItem)] },
      { type: 'snack', items: [buildSnapshotLogItem(validItem)] },
    ],
  });

  replaceMealItemsInLog(log, 'breakfast', []);

  assert.deepEqual(log.meals.map((meal) => meal.type), ['snack']);
  assert.equal(log.totalCalories, 95.13);
});
