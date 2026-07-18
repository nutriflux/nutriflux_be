const { normalizeSearchText } = require('../utils/productSearch');

class TranslationServiceError extends Error {
  constructor(message, code = 'unavailable') {
    super(message);
    this.name = 'TranslationServiceError';
    this.code = code;
  }
}

class TranslationService {
  constructor({
    fetchImpl = global.fetch,
    baseUrl =
      process.env.MYMEMORY_API_URL ||
      'https://api.mymemory.translated.net',
    contactEmail = process.env.MYMEMORY_CONTACT_EMAIL,
    timeoutMs = 6000,
    cacheTtlMs = 24 * 60 * 60 * 1000,
    now = () => Date.now(),
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.baseUrl = baseUrl;
    this.contactEmail = contactEmail;
    this.timeoutMs = timeoutMs;
    this.cacheTtlMs = cacheTtlMs;
    this.now = now;
    this.cache = new Map();
  }

  async toEnglish(text) {
    const normalizedText = normalizeSearchText(text);
    if (!normalizedText) {
      return '';
    }

    const cached = this.cache.get(normalizedText);
    const now = this.now();
    if (cached && cached.expiresAt > now) {
      return cached.translation;
    }

    const url = new URL('/get', this.baseUrl);
    url.searchParams.set('q', text.trim());
    url.searchParams.set('langpair', 'bs|en');
    url.searchParams.set('mt', '1');
    if (this.contactEmail) {
      url.searchParams.set('de', this.contactEmail);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new TranslationServiceError(
          `MyMemory returned HTTP ${response.status}`,
          response.status === 429 ? 'rate_limited' : 'unavailable'
        );
      }

      const payload = await response.json();
      if (payload.quotaFinished === true) {
        throw new TranslationServiceError(
          'MyMemory daily quota is exhausted',
          'rate_limited'
        );
      }

      const translatedText = payload.responseData?.translatedText;
      if (
        Number(payload.responseStatus) !== 200 ||
        typeof translatedText !== 'string' ||
        !translatedText.trim()
      ) {
        throw new TranslationServiceError('MyMemory translation is missing');
      }

      const translation = translatedText.trim().toLowerCase();
      this._storeCache(normalizedText, translation, now);
      return translation;
    } catch (error) {
      if (error instanceof TranslationServiceError) {
        throw error;
      }

      throw new TranslationServiceError(
        error.name === 'AbortError'
          ? 'MyMemory request timed out'
          : 'MyMemory request failed'
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  _storeCache(key, translation, now) {
    if (this.cache.size >= 500) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      translation,
      expiresAt: now + this.cacheTtlMs,
    });
  }
}

module.exports = {
  TranslationService,
  TranslationServiceError,
};
