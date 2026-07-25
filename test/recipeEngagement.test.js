const assert = require('node:assert/strict');
const test = require('node:test');

const {
  canLikeWithRelationships,
} = require('../src/services/recipeEngagement.service');

const recipe = (visibility, author = 'author-1') => ({
  visibility,
  author,
});

test('javno jelo može lajkovati svaki prijavljeni korisnik', () => {
  assert.equal(
    canLikeWithRelationships(recipe('public'), 'viewer-1'),
    true
  );
});

test('privatno jelo nije moguće lajkovati', () => {
  assert.equal(
    canLikeWithRelationships(recipe('private'), 'author-1'),
    false
  );
  assert.equal(
    canLikeWithRelationships(recipe('private'), 'viewer-1'),
    false
  );
});

test('ograničeno jelo može lajkovati samo prijatelj ili autor', () => {
  assert.equal(
    canLikeWithRelationships(recipe('following'), 'viewer-1'),
    false
  );
  assert.equal(
    canLikeWithRelationships(
      recipe('following'),
      'viewer-1',
      new Set(['author-1'])
    ),
    true
  );
  assert.equal(
    canLikeWithRelationships(recipe('following'), 'author-1'),
    true
  );
});

test('stara followers vrijednost tretira se kao ograničeno jelo', () => {
  assert.equal(
    canLikeWithRelationships(
      recipe('followers'),
      'viewer-1',
      new Set(['author-1'])
    ),
    true
  );
});
