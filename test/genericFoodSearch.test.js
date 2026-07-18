const test = require('node:test');
const assert = require('node:assert/strict');

const {
  TranslationService,
  TranslationServiceError,
} = require('../src/services/translation.service');
const {
  UsdaFoodDataError,
  UsdaFoodDataService,
  mapUsdaFood,
} = require('../src/services/usdaFoodData.service');

const usdaFood = {
  fdcId: 175199,
  description: 'BEANS, KIDNEY, RED, MATURE SEEDS, COOKED, BOILED',
  dataType: 'Foundation',
  foodCategory: 'LEGUMES AND LEGUME PRODUCTS',
  score: 971.4,
  foodNutrients: [
    { nutrientId: 1008, nutrientName: 'Energy', unitName: 'KCAL', value: 127 },
    { nutrientId: 1003, nutrientName: 'Protein', unitName: 'G', value: 8.67 },
    {
      nutrientId: 1005,
      nutrientName: 'Carbohydrate, by difference',
      unitName: 'G',
      value: 22.8,
    },
    {
      nutrientId: 1004,
      nutrientName: 'Total lipid (fat)',
      unitName: 'G',
      value: 0.5,
    },
  ],
};

test('MyMemory translates Bosnian queries and caches normalized matches', async () => {
  let requestCount = 0;
  const service = new TranslationService({
    fetchImpl: async (url) => {
      requestCount += 1;
      assert.equal(url.origin, 'https://translate.example.com');
      assert.equal(url.pathname, '/get');
      assert.equal(url.searchParams.get('q'), 'grah');
      assert.equal(url.searchParams.get('langpair'), 'bs|en');
      assert.equal(url.searchParams.get('de'), 'contact@example.com');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          responseStatus: '200',
          responseData: { translatedText: 'BEANS' },
        }),
      };
    },
    baseUrl: 'https://translate.example.com',
    contactEmail: 'contact@example.com',
    now: () => 10000,
  });

  assert.equal(await service.toEnglish('grah'), 'beans');
  assert.equal(await service.toEnglish('  GRAH  '), 'beans');
  assert.equal(requestCount, 1);
});

test('MyMemory exposes a finished quota as a rate-limit error', async () => {
  const service = new TranslationService({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ quotaFinished: true }),
    }),
  });

  await assert.rejects(
    service.toEnglish('grah'),
    (error) =>
      error instanceof TranslationServiceError &&
      error.code === 'rate_limited'
  );
});

test('USDA mapper keeps complete per-100 nutrition and humanizes names', () => {
  assert.deepEqual(mapUsdaFood(usdaFood), {
    externalId: '175199',
    name: 'Beans, kidney, red, mature seeds, cooked, boiled',
    category: 'Legumes and legume products',
    caloriesPer100: 127,
    proteinPer100: 8.67,
    carbsPer100: 22.8,
    fatPer100: 0.5,
    unitType: 'g',
    dataType: 'Foundation',
    score: 971.4,
  });

  assert.equal(
    mapUsdaFood({
      ...usdaFood,
      foodNutrients: usdaFood.foodNutrients.filter(
        (nutrient) => nutrient.nutrientId !== 1004
      ),
    }),
    null
  );
});

test('USDA search requests only generic datasets and caches equal queries', async () => {
  let requestCount = 0;
  const service = new UsdaFoodDataService({
    fetchImpl: async (url, options) => {
      requestCount += 1;
      assert.equal(url.origin, 'https://usda.example.com');
      assert.equal(url.pathname, '/fdc/v1/foods/search');
      assert.equal(url.searchParams.get('api_key'), 'test-key');
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), {
        query: 'beans',
        pageSize: 15,
        pageNumber: 1,
        dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)'],
        requireAllWords: true,
      });
      return {
        ok: true,
        status: 200,
        json: async () => ({ foods: [usdaFood] }),
      };
    },
    baseUrl: 'https://usda.example.com/fdc/v1',
    apiKey: 'test-key',
    now: () => 10000,
  });

  const first = await service.search('beans', { limit: 5 });
  const second = await service.search('BEANS', { limit: 5 });

  assert.equal(first.length, 1);
  assert.deepEqual(second, first);
  assert.equal(requestCount, 1);
});

test('USDA search protects the configured provider interval', async () => {
  const service = new UsdaFoodDataService({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ foods: [usdaFood] }),
    }),
    minRequestIntervalMs: 4000,
    now: () => 10000,
  });

  await service.search('beans');
  await assert.rejects(
    service.search('green peas'),
    (error) =>
      error instanceof UsdaFoodDataError && error.code === 'rate_limited'
  );
});
