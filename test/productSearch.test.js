const test = require('node:test');
const assert = require('node:assert/strict');

const commonProducts = require('../src/data/commonProducts');
const {
  ExternalFoodSearchError,
  OpenFoodFactsService,
  mapOpenFoodFactsHit,
} = require('../src/services/openFoodFacts.service');
const {
  buildSearchTerms,
  normalizeSearchText,
} = require('../src/utils/productSearch');

const openFoodFactsPayload = {
  hits: [
    {
      code: '8600043003321',
      brands: ['Bambi'],
      categories: ['Keksi'],
      product_name: 'Plazma keks',
      image_front_small_url: 'https://images.example.com/plazma.jpg',
      nutriments: {
        'energy-kcal_100g': 443,
        proteins_100g: 11.9,
        carbohydrates_100g: 70.4,
        fat_100g: 12,
      },
    },
  ],
};

test('common catalog contains unique, valid seed products', () => {
  assert.ok(commonProducts.some((product) => product.aliases.includes('mrkva')));
  assert.equal(
    new Set(commonProducts.map((product) => product.key)).size,
    commonProducts.length
  );

  commonProducts.forEach((product) => {
    assert.ok(product.name);
    ['caloriesPer100', 'proteinPer100', 'carbsPer100', 'fatPer100'].forEach(
      (field) => assert.ok(Number.isFinite(product[field]) && product[field] >= 0)
    );
  });
});

test('product search normalization handles Bosnian diacritics and aliases', () => {
  assert.equal(normalizeSearchText('  Pileća PRSA  '), 'pileca prsa');
  assert.equal(normalizeSearchText('Đumbir i čaj'), 'dumbir i caj');
  assert.equal(
    buildSearchTerms({
      name: 'Kuhana bijela riža',
      aliases: ['kuvana bela riza'],
      category: 'Žitarice',
    }),
    'kuhana bijela riza kuvana bela riza zitarice'
  );
});

test('Open Food Facts mapper keeps only complete nutrition results', () => {
  assert.deepEqual(mapOpenFoodFactsHit(openFoodFactsPayload.hits[0]), {
    externalId: '8600043003321',
    barcode: '8600043003321',
    name: 'Plazma keks',
    brand: 'Bambi',
    category: 'Keksi',
    imageUrl: 'https://images.example.com/plazma.jpg',
    caloriesPer100: 443,
    proteinPer100: 11.9,
    carbsPer100: 70.4,
    fatPer100: 12,
    unitType: 'g',
  });
  assert.equal(
    mapOpenFoodFactsHit({
      ...openFoodFactsPayload.hits[0],
      nutriments: { 'energy-kcal_100g': 443 },
    }),
    null
  );
});

test('Open Food Facts uses milliliters when the product has a volume basis', () => {
  const milk = {
    code: '12345678',
    product_name: 'Mlijeko',
    product_quantity_unit: 'ml',
    nutriments: {
      'energy-kcal_100g': 58,
      proteins_100g: 3.2,
      carbohydrates_100g: 4.7,
      fat_100g: 2.8,
    },
  };
  const product = mapOpenFoodFactsHit(milk);
  assert.equal(product.unitType, 'ml');
  assert.equal(product.caloriesPer100, 58);
  assert.equal(
    mapOpenFoodFactsHit({ ...milk, product_quantity_unit: 'g' }).unitType,
    'g'
  );
  assert.equal(
    mapOpenFoodFactsHit({ ...milk, product_quantity_unit: undefined, quantity: '1 L' }).unitType,
    'ml'
  );
});

test('Open Food Facts search sends limited fields and caches equal queries', async () => {
  let requestCount = 0;
  const service = new OpenFoodFactsService({
    fetchImpl: async (url, options) => {
      requestCount += 1;
      assert.equal(url.origin, 'https://search.example.com');
      assert.equal(url.searchParams.get('q'), 'plazma keks');
      assert.equal(url.searchParams.get('page_size'), '5');
      assert.match(options.headers['User-Agent'], /NutriFlux/);
      return {
        ok: true,
        status: 200,
        json: async () => openFoodFactsPayload,
      };
    },
    baseUrl: 'https://search.example.com',
    minRequestIntervalMs: 6500,
    now: () => 10000,
  });

  const first = await service.search('plazma keks', { limit: 5 });
  const second = await service.search('Plazma keks', { limit: 5 });

  assert.equal(first.length, 1);
  assert.deepEqual(second, first);
  assert.equal(requestCount, 1);
});

test('Open Food Facts search protects the provider rate limit', async () => {
  const service = new OpenFoodFactsService({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => openFoodFactsPayload,
    }),
    minRequestIntervalMs: 6500,
    now: () => 10000,
  });

  await service.search('plazma');
  await assert.rejects(
    service.search('jafa keks'),
    (error) =>
      error instanceof ExternalFoodSearchError &&
      error.code === 'rate_limited'
  );
});

test('Open Food Facts barcode lookup maps and caches a product', async () => {
  let requestCount = 0;
  const service = new OpenFoodFactsService({
    fetchImpl: async (url, options) => {
      requestCount += 1;
      assert.equal(url.origin, 'https://world.example.com');
      assert.equal(url.pathname, '/api/v2/product/8600043003321');
      assert.match(url.searchParams.get('fields'), /nutriments/);
      assert.match(options.headers['User-Agent'], /NutriFlux/);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          code: '8600043003321',
          product: openFoodFactsPayload.hits[0],
        }),
      };
    },
    productBaseUrl: 'https://world.example.com',
    now: () => 10000,
  });

  const first = await service.lookupBarcode('8600043003321');
  const second = await service.lookupBarcode('8600043003321');

  assert.equal(first.name, 'Plazma keks');
  assert.deepEqual(second, first);
  assert.equal(requestCount, 1);
});

test('Open Food Facts barcode lookup returns null when product is absent', async () => {
  const service = new OpenFoodFactsService({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ status: 0, product: null }),
    }),
    now: () => 10000,
  });

  assert.equal(await service.lookupBarcode('12345678'), null);
});
