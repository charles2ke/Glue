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

  const crossCatalogue = normalizeStamp({ ...userStamp, scott: '12', sg: '45' });
  assert.equal(planMerge([crossCatalogue], [{ ...crossCatalogue, id: 'cross', sg: '99' }]).conflicts.length, 1);
});

test('whitespace-only catalogue numbers do not match unrelated stamps', () => {
  const first = normalizeStamp({ ...userStamp, name: 'Cherry blossom', scott: ' ', setName: 'Flowers' });
  const second = normalizeStamp({ ...userStamp, id: 'other', name: 'Iris', scott: '\t', setName: 'Flowers' });

  assert.equal(planMerge([first], [second]).conflicts.length, 0);
  assert.deepEqual(findDuplicates([first, second]), []);
  assert.deepEqual(setProgress([first, second], 'Flowers'), { collected: 2, total: null });
});

test('usage differences do not suppress same-issue duplicate matches', () => {
  const mint = normalizeStamp({ ...userStamp, scott: '12', usage: 'mint' });
  const used = normalizeStamp({ ...userStamp, id: 'used', scott: '12', usage: 'used' });
  const conflict = planMerge([mint], [used]).conflicts[0];

  assert.ok(conflict);
  assert.equal(conflict.canCombine, false);
  assert.deepEqual(findDuplicates([mint, used]).map(stamp => stamp.id), [mint.id, used.id]);
});

test('merge keeps sequential changes and preserves noncolliding IDs for both', () => {
  const current = [normalizeStamp({ ...userStamp, id: 'target', scott: '12' })];
  const first = normalizeStamp({ ...userStamp, id: 'first', scott: '12', usage: 'mint' });
  const second = normalizeStamp({ ...userStamp, id: 'second', scott: '12', usage: 'used' });
  const plan = planMerge(current, [first, second]);
  const merge = choices => applyMerge(current, plan, choices, () => 'generated');

  const quantityThenOverwrite = merge(['quantity', 'imported']);
  assert.equal(quantityThenOverwrite.stamps.find(stamp => stamp.id === 'target').quantity, 2);
  assert.equal(quantityThenOverwrite.stamps.find(stamp => stamp.id === 'second').usage, 'used');
  assert.deepEqual(quantityThenOverwrite.report, { added: 1, skipped: 0, replaced: 0, combined: 1 });

  const overwriteThenIncompatibleQuantity = merge(['imported', 'quantity']);
  assert.equal(overwriteThenIncompatibleQuantity.stamps.find(stamp => stamp.id === 'target').usage, 'mint');
  assert.equal(overwriteThenIncompatibleQuantity.stamps.find(stamp => stamp.id === 'target').quantity, 1);
  assert.equal(overwriteThenIncompatibleQuantity.stamps.find(stamp => stamp.id === 'second').usage, 'used');
  assert.deepEqual(overwriteThenIncompatibleQuantity.report, { added: 1, skipped: 0, replaced: 1, combined: 0 });

  const importCopy = normalizeStamp({ ...userStamp, id: 'kept-id' });
  const bothPlan = planMerge([normalizeStamp(userStamp)], [importCopy]);
  const keptBoth = applyMerge([normalizeStamp(userStamp)], bothPlan, ['both'], () => 'generated');
  assert.ok(keptBoth.stamps.some(stamp => stamp.id === 'kept-id'));
  assert.equal(planMerge(keptBoth.stamps, [importCopy]).conflicts[0].kind, 'identical');
});

test('keep mine reserves the original against replacement in either order', () => {
  const original = normalizeStamp({ ...userStamp, id: 'target', scott: '12', quantity: 3 });
  const other = normalizeStamp({ ...userStamp, id: 'other', scott: '12', quantity: 2, notes: 'Imported' });
  for (const mineFirst of [true, false]) {
    const incoming = mineFirst ? [original, other] : [other, original];
    const choices = mineFirst ? ['mine', 'imported'] : ['imported', 'mine'];
    const plan = planMerge([original], incoming);
    assert.deepEqual(plan.conflicts.map(conflict => conflict.kind), mineFirst ? ['identical', 'possible'] : ['possible', 'identical']);
    const result = applyMerge([original], plan, choices, () => 'generated');
    assert.deepEqual(result.stamps.find(stamp => stamp.id === 'target'), original);
    assert.deepEqual(result.stamps.find(stamp => stamp.id === 'other'), other);
    assert.deepEqual(result.report, { added: 1, skipped: 1, replaced: 0, combined: 0 });
    assert.equal(hasUniqueIds(result.stamps), true);
  }
});

test('keep mine permits a separate quantity choice in either order', () => {
  const original = normalizeStamp({ ...userStamp, id: 'target', scott: '12', quantity: 3 });
  const other = normalizeStamp({ ...userStamp, id: 'other', scott: '12', quantity: 2 });
  for (const mineFirst of [true, false]) {
    const incoming = mineFirst ? [original, other] : [other, original];
    const choices = mineFirst ? ['mine', 'quantity'] : ['quantity', 'mine'];
    const result = applyMerge([original], planMerge([original], incoming), choices, () => 'generated');
    assert.deepEqual(result.stamps, [{ ...original, quantity: 5 }]);
    assert.deepEqual(result.report, { added: 0, skipped: 1, replaced: 0, combined: 1 });
  }
});

test('a keep mine reservation does not block changes to another target', () => {
  const first = normalizeStamp({ ...userStamp, id: 'first', scott: '12' });
  const second = normalizeStamp({ ...sample, id: 'second', quantity: 2 });
  const incoming = [
    { ...first },
    { ...second, id: 'second-copy', quantity: 3 }
  ];
  const result = applyMerge([first, second], planMerge([first, second], incoming),
    ['mine', 'quantity'], () => 'generated');

  assert.deepEqual(result.stamps.find(stamp => stamp.id === 'first'), first);
  assert.equal(result.stamps.find(stamp => stamp.id === 'second').quantity, 5);
  assert.deepEqual(result.report, { added: 0, skipped: 1, replaced: 0, combined: 1 });
});

test('same-ID quantity choice remains allowed before the target is modified', () => {
  const current = [normalizeStamp({ ...userStamp, id: 'target' })];
  const incoming = normalizeStamp({ ...userStamp, id: 'target', country: 'France', name: 'French issue', quantity: 2 });
  const plan = planMerge(current, [incoming]);
  const result = applyMerge(current, plan, ['quantity'], () => 'generated');

  assert.equal(result.stamps.length, 1);
  assert.equal(result.stamps[0].country, 'Japan');
  assert.equal(result.stamps[0].quantity, 3);
  assert.deepEqual(result.report, { added: 0, skipped: 0, replaced: 0, combined: 1 });
});

test('quantity merge keeps the incoming record when a prior replacement changed issue identity', () => {
  const current = [normalizeStamp({ ...userStamp, id: 'target', scott: '12' })];
  const replacement = normalizeStamp({ ...userStamp, id: 'target', country: 'France', name: 'French issue' });
  const originalIssue = normalizeStamp({ ...userStamp, id: 'second', scott: '12', quantity: 2 });
  const plan = planMerge(current, [replacement, originalIssue]);
  const result = applyMerge(current, plan, ['imported', 'quantity'], () => 'generated');

  assert.equal(result.stamps.length, 2);
  assert.equal(result.stamps.find(stamp => stamp.id === 'target').country, 'France');
  assert.equal(result.stamps.find(stamp => stamp.id === 'second').quantity, 2);
  assert.deepEqual(result.report, { added: 1, skipped: 0, replaced: 1, combined: 0 });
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

test('rare stamps entry point registers the service worker', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'rare.html'), 'utf8');
  assert.match(html, /<script src="rare\.js" defer><\/script>/);
  const source = fs.readFileSync(path.join(root, 'rare.js'), 'utf8');
  assert.match(source, /navigator\.serviceWorker\.register\('sw\.js'\)/);
});

test('service worker falls back to cache on HTTP errors and returns uncached errors', async () => {
  const root = path.join(__dirname, '..');
  const source = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const listeners = {};
  const cached = { type: 'cached' };
  let cachedResponse = cached;
  const cache = {
    addAll: async () => {},
    match: async () => cachedResponse,
    put: async () => {}
  };
  const context = vm.createContext({
    URL,
    console,
    setTimeout: () => 1,
    caches: {
      open: async () => cache,
      keys: async () => []
    },
    fetch: async () => ({ ok: false, status: 503 }),
    self: {
      registration: { scope: 'https://example.test/' },
      addEventListener(type, listener) { listeners[type] = listener; },
      skipWaiting() {},
      clients: { claim: async () => {} }
    }
  });
  vm.runInContext(source, context, { filename: 'sw.js' });
  let response;
  listeners.fetch({
    request: { method: 'GET', url: 'https://example.test/index.html' },
    waitUntil() {},
    respondWith(promise) { response = promise; }
  });
  assert.strictEqual(await response, cached);
  cachedResponse = undefined;
  listeners.fetch({
    request: { method: 'GET', url: 'https://example.test/index.html' },
    waitUntil() {},
    respondWith(promise) { response = promise; }
  });
  assert.equal((await response).status, 503);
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

function appHarness(records, { meta } = {}) {
  const collectionKey = 'postmark-collection-v1';
  const storage = new Map([[collectionKey, JSON.stringify(records)]]);
  if (meta) storage.set('postmark-meta-v1', JSON.stringify(meta));
  const writes = [];
  const elements = new Map();
  const document = { activeElement: null };
  class Element {
    constructor(tag = 'div') {
      this.tag = tag;
      this.children = [];
      this.listeners = {};
      this.attributes = {};
      this.classList = { add() {}, remove() {} };
      this.files = [];
      this._value = '';
    }
    set value(value) { this._value = String(value); }
    get value() { return this._value; }
    set textContent(value) { this.text = String(value); this.children = []; }
    get textContent() { return this.text || ''; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(type, listener) { this.listeners[type] = listener; }
    removeEventListener(type) { delete this.listeners[type]; }
    querySelectorAll() { return []; }
    querySelector(selector) { return selector === 'button' ? this.children.find(child => child.tag === 'button') : null; }
    contains(child) { return this === child || this.children.some(item => item.contains(child)); }
    focus() { document.activeElement = this; }
    click() { return this.listeners.click?.({ target: this }); }
    reset() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  document.getElementById = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  document.createElement = tag => new Element(tag);
  document.querySelectorAll = () => [];
  const localStorage = {
    get length() { return storage.size; },
    key(index) { return [...storage.keys()][index]; },
    getItem(key) { return storage.get(key) ?? null; },
    setItem(key, value) {
      writes.push({ key, value });
      storage.set(key, value);
    }
  };
  let uuid = 0;
  const context = vm.createContext({
    window: {}, document, localStorage,
    crypto: { randomUUID: () => `generated-${++uuid}` },
    console: { error() {} },
    setTimeout: () => 1, clearTimeout() {},
    confirm: () => true, Blob,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }
  });
  for (const script of ['collection.js', 'app.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', script), 'utf8'), context, { filename: script });
  }
  function button(label) {
    const visit = node => {
      if (!(node instanceof Element)) return;
      if (node.attributes['aria-label'] === label) return node;
      for (const child of node.children) {
        const found = visit(child);
        if (found) return found;
      }
    };
    const found = visit(document.getElementById('stamp-list'));
    assert.ok(found, `Missing button ${label}`);
    return found;
  }
  return {
    document, writes, button,
    get: id => document.getElementById(id),
    saved: () => JSON.parse(storage.get(collectionKey))
  };
}

test('app regression: duplicate trash IDs restore the chosen card and Undo', () => {
  const records = [
    { ...userStamp, name: 'New copy' },
    { ...userStamp, name: 'Old copy', deletedAt: Date.now() - DAY }
  ];
  const app = appHarness(records);
  app.button('Remove New copy').click();
  const deleted = app.saved().filter(item => item.deletedAt);
  assert.equal(deleted.length, 2);
  assert.notEqual(deleted[0].id, deleted[1].id);
  app.get('view').value = 'trash';
  app.get('view').listeners.change();
  app.button('Restore Old copy').click();
  assert.deepEqual(app.saved().filter(item => !item.deletedAt).map(item => item.name), ['Old copy']);
  assert.deepEqual(app.saved().filter(item => item.deletedAt).map(item => item.name), ['New copy']);

  const undoApp = appHarness(records);
  undoApp.button('Remove New copy').click();
  undoApp.get('toast').querySelector('button').click();
  assert.deepEqual(undoApp.saved().filter(item => !item.deletedAt).map(item => item.name), ['New copy']);
  assert.deepEqual(undoApp.saved().filter(item => item.deletedAt).map(item => item.name), ['Old copy']);
});

test('app regression: both backup reminder actions return keyboard focus', () => {
  for (const id of ['backup-button', 'backup-later']) {
    const app = appHarness([userStamp], { meta: { changes: 10, dirtySince: 0, lastBackup: 0, snoozeUntil: 0 } });
    assert.equal(app.get('backup-reminder').hidden, false);
    app.get(id).focus();
    app.get(id).click();
    assert.equal(app.get('backup-reminder').hidden, true);
    assert.strictEqual(app.document.activeElement, app.get('results-label'));
  }
});

test('app regression: editing an empty ID updates the existing record', async () => {
  const app = appHarness([{ ...userStamp, id: '' }]);
  app.button('Edit Cherry blossom').click();
  app.get('name').value = 'Edited blossom';
  await app.get('stamp-form').listeners.submit({ preventDefault() {} });
  assert.equal(app.get('stamp-error').textContent, '');
  assert.equal(app.saved().length, 1);
  assert.equal(app.saved()[0].id, '');
  assert.equal(app.saved()[0].name, 'Edited blossom');
});
