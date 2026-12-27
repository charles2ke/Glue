'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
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

test('classic scripts initialize and render the collection together', () => {
  const elements = new Map();
  function makeElement() {
    return {
      value: '',
      children: [],
      listeners: {},
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      setAttribute() {},
      addEventListener(type, listener) { this.listeners[type] = listener; }
    };
  }
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement());
      return elements.get(id);
    },
    createElement: makeElement,
    querySelectorAll: () => []
  };
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map(match => match[1]);
  assert.deepEqual(scripts, ['collection.js', 'app.js']);
  const context = vm.createContext({ window: {}, document, localStorage: { getItem: () => null } });
  for (const script of scripts) {
    vm.runInContext(fs.readFileSync(path.join(root, script), 'utf8'), context, { filename: script });
  }
  assert.equal(document.getElementById('stamp-count').textContent, 6);
  assert.equal(document.getElementById('stamp-list').children[0].children.length, 6);
  const search = document.getElementById('search');
  search.value = 'Japan';
  search.listeners.input();
  assert.equal(document.getElementById('results-label').textContent, '1 STAMP FOUND');
});
