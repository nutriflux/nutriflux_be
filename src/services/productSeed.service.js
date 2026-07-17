const FoodProduct = require('../models/FoodProduct');
const commonProducts = require('../data/commonProducts');
const { buildSearchTerms } = require('../utils/productSearch');

const seedCommonProducts = async () => {
  const operations = commonProducts.map((product, index) => {
    const { key, ...values } = product;
    const aliases = values.aliases || [];

    return {
      updateOne: {
        filter: {
          externalSource: 'nutriflux',
          externalId: key,
        },
        update: {
          $set: {
            ...values,
            aliases,
            searchTerms: buildSearchTerms({ ...values, aliases }),
            unitType: values.unitType || 'g',
            source: 'curated',
            externalSource: 'nutriflux',
            externalId: key,
            popularityScore: commonProducts.length - index,
            isPublic: true,
          },
        },
        upsert: true,
      },
    };
  });

  await FoodProduct.bulkWrite(operations, { ordered: false });
  console.log(`Common food catalog ready: ${commonProducts.length} products`);
};

module.exports = seedCommonProducts;
