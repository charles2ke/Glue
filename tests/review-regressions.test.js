'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const collection = require('../collection.js');

test('a nonnumeric legacy deletedAt value keeps Edit but protects the record from removal', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const prefix = source.slice(0, source.indexOf('function groupName('));
  const created = [];
  const notifications = [];
  const writes = [];
  const context = vm.createContext({
    window: { PostmarkCollection: collection },
    document: {
      createElement(tag) {
        const node = {
          tag, children: [], attributes: {}, append(...children) { this.children.push(...children); },
          setAttribute(name, value) { this.attributes[name] = value; },
          addEventListener(name, callback) { this.listeners ??= {}; this.listeners[name] = callback; }
        };
        created.push(node);
        return node;
      }
    },
    localStorage: { setItem: (...args) => writes.push(args) },
    notifications
  });
  const stamp = collection.normalizeStamp({
    id: 'legacy-active', name: 'Old stamp', country: 'Japan', year: '1962', price: 18,
    sample: 'japan', deletedAt: 'legacy note'
  });
  context.stamp = stamp;
  context.editedStamp = null;

  vm.runInContext(prefix, context);
  vm.runInContext('notify = message => notifications.push(message)', context);
  vm.runInContext('openStampDialog = value => { editedStamp = value; }', context);
  vm.runInContext('card(stamp, 0)', context);

  const buttons = created.filter(node => node.tag === 'button');
  const actions = buttons.map(node => node.attributes['aria-label']).sort();
  assert.deepEqual(actions, [
    'Request a physical Old stamp stamp',
    'Edit Old stamp',
    'Remove Old stamp'
  ].sort());

  buttons.find(node => node.attributes['aria-label'] === 'Edit Old stamp').listeners.click();
  assert.strictEqual(context.editedStamp, stamp);
  buttons.find(node => node.attributes['aria-label'] === 'Remove Old stamp').listeners.click();
  assert.equal(stamp.deletedAt, 'legacy note');
  assert.deepEqual(writes, []);
  assert.match(notifications[0], /legacy deletion data.*not be removed.*not been changed/i);
});

test('the import dialog has an accessible heading label', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const dialog = html.match(/<dialog id="import-dialog"([^>]*)>([\s\S]*?)<\/dialog>/);
  assert.ok(dialog);
  const label = dialog[1].match(/\baria-labelledby="([^"]+)"/)?.[1];
  assert.ok(label, 'import dialog has aria-labelledby');
  assert.match(dialog[2], new RegExp(`<h2\\b[^>]*\\bid="${label}"`), `dialog heading ${label} exists`);
});
