'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const collection = require('../collection.js');

const oldStamp = {
  id: 'old', name: 'Old stamp', country: 'Japan', year: '1962', price: 18,
  sample: 'japan', quantity: '1', albumPage: 'A4'
};

test('migrates a numeric legacy quantity and preserves additional fields', () => {
  const [migrated] = collection.migrateCollection([oldStamp]);
  assert.equal(collection.validStamp(migrated), true);
  const normalized = collection.normalizeStamp(migrated);
  assert.equal(normalized.quantity, 1);
  assert.equal(normalized.albumPage, 'A4');
  assert.equal(collection.normalizeStamp(JSON.parse(JSON.stringify(normalized))).albumPage, 'A4');
  assert.equal('albumPage' in collection.withoutPrivateDetails(normalized), false);
  assert.equal(collection.normalizeStamp({ ...migrated, deletedAt: 'album note' }).deletedAt, 'album note');
  assert.equal(collection.validStamp(collection.migrateCollection([{ ...oldStamp, quantity: 'no' }])[0]), false);
});

test('a failed or ambiguous collection load blocks collection writes', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const prefix = source.slice(0, source.indexOf('function storageRatio()'));
  for (const record of [{ ...oldStamp, quantity: 'unrecognized' }, { ...oldStamp, deletedAt: 1 }]) {
    const writes = [];
    const context = vm.createContext({
      window: { PostmarkCollection: collection },
      document: { querySelectorAll: () => [] },
      console: { error() {} },
      localStorage: {
        getItem: () => JSON.stringify([record]),
        setItem: (...args) => writes.push(args)
      }
    });
    vm.runInContext(prefix, context);
    vm.runInContext('notify = () => {}; stamps = loadCollection();', context);
    assert.equal(vm.runInContext('saveCollection([], [], () => {})', context), false);
    assert.deepEqual(writes, []);
  }
});
