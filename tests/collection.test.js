'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const {
  DAY, applyMerge, backupDue, findDuplicates, hasUniqueIds, lookupLinks, normalizeStamp, planMerge,
  searchText, setProgress, splitTrash, toCsv, totals, validCollection, validStamp, withoutPrivateDetails
} = require('../collection.js');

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

test('old records gain defaults without losing anything', () => {
  for (const old of [sample, userStamp]) {
    const stamp = normalizeStamp(old);
    for (const [key, value] of Object.entries(old)) assert.deepEqual(stamp[key], value);
    assert.equal(stamp.quantity, 1);
    assert.equal(stamp.usage, '');
    assert.equal(stamp.condition, '');
    assert.equal(stamp.currency, 'USD');
    assert.equal(stamp.status, 'owned');
    assert.equal(validStamp(stamp), true);
    assert.deepEqual(normalizeStamp(JSON.parse(JSON.stringify(stamp))), stamp);
  }
});

test('validates the added details', () => {
  const valid = { quantity: 3, usage: 'mint', faults: ['hinged'], currency: 'EUR', usedValue: 2, purchaseDate: '2024-02-29' };
  assert.equal(validStamp({ ...userStamp, ...valid }), true);
  for (const bad of [
    { quantity: 0 }, { quantity: 1.5 }, { usage: 'toString' }, { faults: ['unknown'] }, { faults: 'hinged' },
    { currency: 'BTC' }, { usedValue: -1 }, { purchaseDate: '2023-02-29' }, { notes: 'x'.repeat(1001) }, { status: 'lost' }
  ]) assert.equal(validStamp({ ...userStamp, ...bad }), false, JSON.stringify(bad));
  const { image, ...noPhoto } = userStamp;
  assert.equal(validStamp(noPhoto), false);
  assert.equal(validStamp({ ...noPhoto, status: 'wanted' }), true);
});

test('merging reports duplicates and never drops a stamp by default', () => {
  const current = [sample, userStamp].map(normalizeStamp);
  const incoming = [
    sample,
    { ...userStamp, name: 'Renamed' },
    { ...userStamp, id: 'other', name: ' cherry BLOSSOM ', quantity: 2 },
    { ...userStamp, id: 'new', denomination: '80 yen', name: 'Crane' }
  ];
  const plan = planMerge(current, incoming);
  assert.deepEqual(plan.added.map(stamp => stamp.id), ['new']);
  assert.deepEqual(plan.conflicts.map(conflict => conflict.kind), ['identical', 'changed', 'possible']);
  let id = 0;
  const merge = choices => applyMerge(current, plan, choices, () => `generated-${id++}`);

  const both = merge(['mine', 'both', 'both']);
  assert.equal(both.stamps.length, 5);
  assert.equal(hasUniqueIds(both.stamps), true);
  assert.deepEqual(both.report, { added: 3, skipped: 1, replaced: 0, combined: 0 });

  const combined = merge(['mine', 'mine', 'quantity']);
  assert.equal(combined.stamps.find(stamp => stamp.id === 'user-stamp').quantity, 3);

  const replacedTwice = merge(['mine', 'imported', 'imported']);
  assert.equal(replacedTwice.stamps.length, 4);
  assert.deepEqual(replacedTwice.report, { added: 2, skipped: 1, replaced: 1, combined: 0 });
  assert.equal(current[1].quantity, 1);
});

test('catalogue numbers and details separate or match stamps', () => {
  const base = normalizeStamp({ ...userStamp, scott: '12' });
  const plan = changes => planMerge([base], [{ ...base, id: 'other', ...changes }]).conflicts;
  assert.equal(plan({ name: 'Sakura' }).length, 1);
  assert.equal(plan({ scott: '13' }).length, 0);
  assert.equal(plan({ scott: '', year: '1999' }).length, 0);
  assert.equal(plan({ status: 'wanted' })[0].canCombine, false);
  assert.equal(plan({ quantity: 9999 })[0].canCombine, false);
});

test('totals use quantity, condition and currency, and leave out wanted stamps', () => {
  const stamps = [
    { ...userStamp, quantity: 2, usage: 'used', usedValue: 5, purchasePrice: 3 },
    { ...sample, currency: 'EUR' },
    { ...userStamp, id: 'want', country: 'Peru', status: 'wanted' }
  ].map(normalizeStamp);
  assert.deepEqual(totals(stamps), { count: 3, countries: 1, value: { USD: 10, EUR: 18 }, cost: { USD: 6 }, costedValue: { USD: 10 } });
  assert.deepEqual(findDuplicates(stamps).map(stamp => stamp.id), ['user-stamp']);
});

test('set progress counts different owned stamps', () => {
  const stamps = [
    { ...userStamp, setName: 'Flowers', setTotal: 12 },
    { ...userStamp, id: 'spare', setName: 'flowers' },
    { ...userStamp, id: 'b', name: 'Iris', setName: 'Flowers' },
    { ...userStamp, id: 'c', name: 'Lily', setName: 'Flowers', status: 'wanted' }
  ].map(normalizeStamp);
  assert.deepEqual(setProgress(stamps, 'Flowers'), { collected: 2, total: 12 });
});

test('trash is kept apart from the collection and expires', () => {
  const now = 100 * DAY;
  const result = splitTrash([
    sample, { ...userStamp, deletedAt: now - DAY }, { ...userStamp, id: 'expired', deletedAt: now - 31 * DAY }
  ], now);
  assert.deepEqual(result.stamps.map(stamp => stamp.id), ['sample-japan']);
  assert.deepEqual(result.trash.map(stamp => stamp.id), ['user-stamp']);
  assert.equal('deletedAt' in normalizeStamp(result.trash[0]), false);
});

test('CSV escapes text and blocks spreadsheet formulas', () => {
  const stamp = normalizeStamp({ ...userStamp, name: '=HYPERLINK("x"),1', notes: 'two\nlines', seller: 'Private' });
  const csv = toCsv([stamp]);
  assert.match(csv, /"'=HYPERLINK\(""x""\),1"/);
  assert.match(csv, /"two\nlines"/);
  assert.doesNotMatch(csv, /data:image/);
  assert.doesNotMatch(toCsv([withoutPrivateDetails(stamp)]), /Private|two/);
});

test('search covers details and lookup links are encoded', () => {
  assert.match(searchText(normalizeStamp({ ...userStamp, sg: '45', theme: 'Birds', usage: 'mint' })), /mint.*birds.*sg 45/);
  assert.deepEqual(lookupLinks({ country: ' ', year: '', denomination: '' }), []);
  assert.match(lookupLinks({ country: 'A&B', year: '1964', denomination: '80 yen' })[0].url, /A%26B%201964%2080%20yen/);
});

test('backup reminders depend on age, changes, storage and snoozing', () => {
  const now = 100 * DAY;
  const meta = { changes: 1, dirtySince: now, snoozeUntil: 0 };
  assert.equal(backupDue(meta, 0, now), false);
  assert.equal(backupDue(meta, 0.8, now), true);
  assert.equal(backupDue({ ...meta, changes: 10 }, 0, now), true);
  assert.equal(backupDue({ ...meta, dirtySince: now - 14 * DAY }, 0, now), true);
  assert.equal(backupDue({ changes: 10, dirtySince: 0, snoozeUntil: now + 1 }, 1, now), false);
  assert.equal(backupDue({ changes: 0, dirtySince: 0, snoozeUntil: 0 }, 1, now), false);
});

test('offline cache lists files that exist', () => {
  const root = path.join(__dirname, '..');
  const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const files = [...source.match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  for (const file of files) assert.equal(fs.existsSync(path.join(root, file)), true, file);
  for (const page of ['index.html', 'rare.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    for (const [, file] of html.matchAll(/(?:script src|link rel="[^"]+" href)="([^"]+)"/g)) assert.equal(files.includes(file), true, file);
  }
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
