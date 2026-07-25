const { createError } = require('../utils/validation');

const DEFAULT_UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';
const DEFAULT_API_URL = 'https://api.imagekit.io/v1';

class ImageKitService {
  constructor({
    privateKey = process.env.IMAGEKIT_PRIVATE_KEY,
    uploadUrl = process.env.IMAGEKIT_UPLOAD_URL || DEFAULT_UPLOAD_URL,
    apiUrl = process.env.IMAGEKIT_API_URL || DEFAULT_API_URL,
    fetchImpl = globalThis.fetch,
  } = {}) {
    this.privateKey = privateKey;
    this.uploadUrl = uploadUrl;
    this.apiUrl = apiUrl.replace(/\/$/, '');
    this.fetch = fetchImpl;
  }

  get isConfigured() {
    return Boolean(this.privateKey);
  }

  authorizationHeader() {
    if (!this.privateKey) {
      throw createError(
        'Upload slike nije podešen. Dodaj IMAGEKIT_PRIVATE_KEY na server.',
        503
      );
    }

    return `Basic ${Buffer.from(`${this.privateKey}:`).toString('base64')}`;
  }

  async uploadRecipeImage(file, userId) {
    return this.uploadImage(file, {
      folder: `/nutriflux/recipes/${userId}`,
      fallbackName: 'recipe.jpg',
      invalidMessage: 'Slika jela nije ispravna.',
    });
  }

  async uploadAvatar(file, userId) {
    return this.uploadImage(file, {
      folder: `/nutriflux/avatars/${userId}`,
      fallbackName: 'avatar.jpg',
      invalidMessage: 'Profilna slika nije ispravna.',
    });
  }

  async uploadImage(file, { folder, fallbackName, invalidMessage }) {
    if (!file?.buffer || !file?.mimetype) {
      throw createError(invalidMessage, 400);
    }
    const form = new FormData();
    const safeOriginalName = (file.originalname || fallbackName).replace(
      /[^a-zA-Z0-9._-]/g,
      '-'
    );
    form.append('file', new Blob([file.buffer], { type: file.mimetype }));
    form.append('fileName', `${Date.now()}-${safeOriginalName}`);
    form.append('folder', folder);
    form.append('useUniqueFileName', 'true');

    let response;
    try {
      response = await this.fetch(this.uploadUrl, {
        method: 'POST',
        headers: { Authorization: this.authorizationHeader() },
        body: form,
      });
    } catch (_) {
      throw createError('ImageKit trenutno nije dostupan. Pokušaj ponovo.', 503);
    }

    const result = await safeJson(response);
    if (!response.ok || !result.fileId || !result.url) {
      throw createError(
        result.message || 'Slika se nije mogla poslati na ImageKit.',
        response.status >= 400 && response.status < 500 ? 400 : 503
      );
    }

    return {
      fileId: result.fileId,
      url: result.url,
      thumbnailUrl: result.thumbnailUrl || result.url,
    };
  }

  async deleteFile(fileId) {
    if (!fileId || !this.isConfigured) {
      return false;
    }

    const response = await this.fetch(
      `${this.apiUrl}/files/${encodeURIComponent(fileId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: this.authorizationHeader() },
      }
    );

    if (!response.ok && response.status !== 404) {
      throw createError('ImageKit slika se nije mogla obrisati.', 503);
    }

    return true;
  }
}

const safeJson = async (response) => {
  try {
    return await response.json();
  } catch (_) {
    return {};
  }
};

module.exports = { ImageKitService };
