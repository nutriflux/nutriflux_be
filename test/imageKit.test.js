const test = require('node:test');
const assert = require('node:assert/strict');

const { ImageKitService } = require('../src/services/imageKit.service');

test('ImageKit upload uses backend private-key authentication', async () => {
  let captured;
  const service = new ImageKitService({
    privateKey: 'private_test_key',
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return new Response(
        JSON.stringify({
          fileId: 'file-123',
          url: 'https://ik.imagekit.io/demo/recipe.jpg',
          thumbnailUrl: 'https://ik.imagekit.io/demo/tr:n-media_library_thumbnail/recipe.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const result = await service.uploadRecipeImage(
    {
      buffer: Buffer.from('image'),
      mimetype: 'image/jpeg',
      originalname: 'moje jelo.jpg',
    },
    'user-1'
  );

  assert.equal(captured.url, 'https://upload.imagekit.io/api/v1/files/upload');
  assert.equal(captured.options.method, 'POST');
  assert.equal(
    captured.options.headers.Authorization,
    `Basic ${Buffer.from('private_test_key:').toString('base64')}`
  );
  assert.ok(captured.options.body instanceof FormData);
  assert.equal(result.fileId, 'file-123');
  assert.match(result.url, /^https:\/\/ik\.imagekit\.io\//);
});

test('ImageKit delete targets the stored file ID', async () => {
  let captured;
  const service = new ImageKitService({
    privateKey: 'private_test_key',
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return new Response(null, { status: 204 });
    },
  });

  assert.equal(await service.deleteFile('file/with spaces'), true);
  assert.equal(
    captured.url,
    'https://api.imagekit.io/v1/files/file%2Fwith%20spaces'
  );
  assert.equal(captured.options.method, 'DELETE');
});

test('avatar upload uses the dedicated user folder', async () => {
  let uploadedFolder;
  const service = new ImageKitService({
    privateKey: 'private_test_key',
    fetchImpl: async (_url, options) => {
      uploadedFolder = options.body.get('folder');
      return new Response(
        JSON.stringify({
          fileId: 'avatar-123',
          url: 'https://ik.imagekit.io/demo/avatar.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const result = await service.uploadAvatar(
    {
      buffer: Buffer.from('avatar'),
      mimetype: 'image/jpeg',
      originalname: 'moja slika.jpg',
    },
    'user-1'
  );

  assert.equal(uploadedFolder, '/nutriflux/avatars/user-1');
  assert.equal(result.fileId, 'avatar-123');
  assert.equal(result.thumbnailUrl, result.url);
});
