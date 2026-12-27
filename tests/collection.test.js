'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { hasUniqueIds, validCollection, validStamp } = require('../collection.js');

const sample = {
  id: 'sample-japan',
  name: 'Mount Fuji',
  country: 'Japan',
  year: '1962',
  price: 18,
  sample: 'japan'
};

const userStamp = {
  id: 'user-stamp',
  name: 'Cherry blossom',
  country: 'Japan',
  year: '2024',
  price: 12.5,
  image: 'data:image/jpeg;base64,abc123=='
};

test('accepts bundled examples and uploaded-image stamps', () => {
  assert.equal(validStamp(sample), true);
  assert.equal(validStamp(userStamp), true);
  assert.equal(validCollection([sample, userStamp]), true);
});

test('rejects invalid details and unsafe image data', () => {
  assert.equal(validStamp({ ...userStamp, price: Infinity }), false);
  assert.equal(validStamp({ ...userStamp, year: '2101' }), false);
  assert.equal(validStamp({ ...userStamp, image: 'data:image/svg+xml,<svg/>' }), false);
  assert.equal(validStamp({ ...userStamp, image: `data:image/jpeg;base64,${'a'.repeat(2000000)}` }), false);
  assert.equal(validStamp({ ...sample, sample: 'unknown' }), false);
  assert.equal(validCollection([sample, null]), false);
  assert.equal(validCollection({ stamps: [sample] }), false);
});

test('detects duplicate IDs in imported collections', () => {
  assert.equal(hasUniqueIds([sample, userStamp]), true);
  assert.equal(hasUniqueIds([sample, { ...sample }]), false);
});
