const { roundNutrition } = require('./nutrition');
const {
  ensureNumberBetween,
  ensureOneOf,
  ensureString,
  requireFields,
} = require('./validation');

const LOG_UNIT_TYPES = ['g', 'ml', 'piece', 'serving'];

const buildSnapshotLogItem = (body) => {
  requireFields(body, [
    'name',
    'quantity',
    'unitType',
    'calories',
    'protein',
    'carbs',
    'fat',
  ]);

  return {
    itemType: 'snapshot',
    nameSnapshot: ensureString(body.name, 'name', {
      minLength: 1,
      maxLength: 120,
    }),
    quantity: ensureNumberBetween(body.quantity, 'quantity', 0.01, 100000),
    unitType: ensureOneOf(body.unitType, 'unitType', LOG_UNIT_TYPES),
    calories: roundNutrition(
      ensureNumberBetween(body.calories, 'calories', 0, 100000)
    ),
    protein: roundNutrition(
      ensureNumberBetween(body.protein, 'protein', 0, 100000)
    ),
    carbs: roundNutrition(
      ensureNumberBetween(body.carbs, 'carbs', 0, 100000)
    ),
    fat: roundNutrition(ensureNumberBetween(body.fat, 'fat', 0, 100000)),
    isCustom: body.isCustom === true,
  };
};

module.exports = {
  buildSnapshotLogItem,
  LOG_UNIT_TYPES,
};
