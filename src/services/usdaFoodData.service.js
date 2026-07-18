const { roundNutrition } = require('../utils/nutrition');
const { normalizeSearchText } = require('../utils/productSearch');

class UsdaFoodDataError extends Error {
  constructor(message, code = 'unavailable') {
    super(message);
    this.name = 'UsdaFoodDataError';
    this.code = code;
  }
}

class UsdaFoodDataService {
  constructor({
    fetchImpl = global.fetch,
    baseUrl =
      process.env.USDA_API_URL || 'https://api.nal.usda.gov/fdc/v1',
    apiKey = process.env.USDA_API_KEY || 'DEMO_KEY',
    timeoutMs = 9000,
    cacheTtlMs = 30 * 60 * 1000,
    minRequestIntervalMs = 4000,
    now = () => Date.now(),
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
    this.cacheTtlMs = cacheTtlMs;
    this.minRequestIntervalMs = minRequestIntervalMs;
    this.now = now;
    this.cache = new Map();
    this.lastRequestAt = 0;
  }

  async search(query, { limit = 6 } = {}) {
    const normalizedQuery = normalizeSearchText(query);
    if (normalizedQuery.length < 2) {
      return [];
    }

    const safeLimit = Math.min(Math.max(limit, 1), 10);
    const cacheKey = `${normalizedQuery}:${safeLimit}`;
    const cached = this.cache.get(cacheKey);
    const now = this.now();
    if (cached && cached.expiresAt > now) {
      return cached.products;
    }

    if (
      this.lastRequestAt > 0 &&
      now - this.lastRequestAt < this.minRequestIntervalMs
    ) {
      throw new UsdaFoodDataError(
        'USDA search is locally rate limited',
        'rate_limited'
      );
    }

    this.lastRequestAt = now;
    const url = new URL(`${this.baseUrl}/foods/search`);
    url.searchParams.set('api_key', this.apiKey);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: query.trim(),
          pageSize: Math.min(safeLimit * 3, 25),
          pageNumber: 1,
          dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)'],
          requireAllWords: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new UsdaFoodDataError(
          `USDA FoodData Central returned HTTP ${response.status}`,
          response.status === 429 ? 'rate_limited' : 'unavailable'
        );
      }

      const payload = await response.json();
      const foods = Array.isArray(payload.foods) ? payload.foods : [];
      const products = foods
        .map(mapUsdaFood)
        .filter(Boolean)
        .sort(compareUsdaProducts)
        .slice(0, safeLimit);

      this._storeCache(cacheKey, products, now);
      return products;
    } catch (error) {
      if (error instanceof UsdaFoodDataError) {
        throw error;
      }

      throw new UsdaFoodDataError(
        error.name === 'AbortError'
          ? 'USDA FoodData Central request timed out'
          : 'USDA FoodData Central request failed'
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  _storeCache(key, products, now) {
    if (this.cache.size >= 300) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      products,
      expiresAt: now + this.cacheTtlMs,
    });
  }
}

const mapUsdaFood = (food) => {
  if (!food || typeof food !== 'object') {
    return null;
  }

  const externalId = Number.isFinite(food.fdcId)
    ? String(food.fdcId)
    : undefined;
  const name = humanizeDescription(food.description);
  const nutrients = Array.isArray(food.foodNutrients)
    ? food.foodNutrients
    : [];
  if (!externalId || !name || nutrients.length === 0) {
    return null;
  }

  const caloriesPer100 = calorieValue(nutrients);
  const proteinPer100 = nutrientValue(nutrients, [1003]);
  const carbsPer100 = nutrientValue(nutrients, [1005]);
  const fatPer100 = nutrientValue(nutrients, [1004]);
  if (
    caloriesPer100 === null ||
    proteinPer100 === null ||
    carbsPer100 === null ||
    fatPer100 === null
  ) {
    return null;
  }

  return {
    externalId,
    name,
    category:
      humanizeDescription(food.foodCategory) ||
      `USDA ${food.dataType || ''}`.trim(),
    caloriesPer100,
    proteinPer100,
    carbsPer100,
    fatPer100,
    unitType: 'g',
    dataType: stringValue(food.dataType),
    score: Number.isFinite(food.score) ? food.score : 0,
  };
};

const calorieValue = (nutrients) => {
  const kcal = nutrientValue(nutrients, [1008, 2047, 2048], 'KCAL');
  if (kcal !== null) {
    return kcal;
  }

  const kilojoules = nutrientValue(nutrients, [1062], 'KJ');
  return kilojoules === null ? null : roundNutrition(kilojoules / 4.184);
};

const nutrientValue = (nutrients, nutrientIds, requiredUnit) => {
  for (const nutrientId of nutrientIds) {
    const nutrient = nutrients.find(
      (entry) =>
        entry?.nutrientId === nutrientId &&
        (!requiredUnit ||
          String(entry.unitName || '').toUpperCase() === requiredUnit)
    );
    const value = Number(nutrient?.value);
    if (Number.isFinite(value) && value >= 0) {
      return roundNutrition(value);
    }
  }
  return null;
};

const compareUsdaProducts = (first, second) => {
  const typeRank = {
    Foundation: 0,
    'SR Legacy': 1,
    'Survey (FNDDS)': 2,
  };
  const firstRank = typeRank[first.dataType] ?? 3;
  const secondRank = typeRank[second.dataType] ?? 3;
  return firstRank - secondRank || second.score - first.score;
};

const stringValue = (value) =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

const humanizeDescription = (value) => {
  const text = stringValue(value);
  if (!text || text !== text.toUpperCase()) {
    return text;
  }

  const lowercase = text.toLocaleLowerCase('en-US');
  return `${lowercase[0].toUpperCase()}${lowercase.slice(1)}`;
};

module.exports = {
  UsdaFoodDataError,
  UsdaFoodDataService,
  mapUsdaFood,
};
