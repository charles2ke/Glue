'use strict';

(function () {
const sampleDesigns = {
  japan: ['#d7e4dc', '#718f83', 'JAPAN · NIPPON', '☀', '80'],
  france: ['#e7d6cf', '#b57c6b', 'RÉPUBLIQUE FRANÇAISE', '✿', '20'],
  italy: ['#d8e6e1', '#759d9d', 'ITALIA', '≈', '70'],
  britain: ['#e5e0cc', '#849178', 'GREAT BRITAIN', '❧', '12'],
  usa: ['#ecdcc7', '#c18e72', 'UNITED STATES', '✾', '15'],
  switzerland: ['#dbe2d2', '#8e9f83', 'HELVETIA', '▲', '40']
};

const usages = { '': 'Not set', mint: 'Mint', unused: 'Unused', used: 'Used' };
const statuses = { owned: 'In my collection', swap: 'For swap', wanted: 'Wanted' };
const faultLabels = { hinged: 'Hinged', thinned: 'Thinned', toned: 'Toned', creased: 'Creased', torn: 'Torn' };
const catalogues = { scott: 'Scott', sg: 'SG', michel: 'Michel', yvert: 'Yvert' };
const currencies = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'INR'];
const textLimits = {
  condition: 200, scott: 40, sg: 40, michel: 40, yvert: 40, denomination: 40, colour: 40,
  perforation: 40, watermark: 80, theme: 80, setName: 80, seller: 80, notes: 1000
};
const optionalAmounts = ['mintValue', 'unusedValue', 'usedValue', 'purchasePrice'];
const MAX_QUANTITY = 9999;
const DAY = 24 * 60 * 60 * 1000;
const TRASH_DAYS = 30;
// Browsers do not report the local storage limit; about 5 million characters is typical.
const STORAGE_LIMIT = 5 * 1024 * 1024;
const STORAGE_WARNING = 0.8;

function validAmount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000000;
}

function validCount(value, max) {
  return Number.isInteger(value) && value >= 1 && value <= max;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// Fields added after the first release may be missing from older saved data and exports.
function validDetails(item) {
  const optional = (key, check) => item[key] === undefined || check(item[key]);
  return Object.entries(textLimits).every(([key, limit]) => optional(key, value => typeof value === 'string' && value.length <= limit)) &&
    optionalAmounts.every(key => optional(key, value => value === null || validAmount(value))) &&
    optional('quantity', value => validCount(value, MAX_QUANTITY)) &&
    optional('setTotal', value => value === null || validCount(value, MAX_QUANTITY)) &&
    optional('usage', value => typeof value === 'string' && Object.hasOwn(usages, value)) &&
    optional('status', value => typeof value === 'string' && Object.hasOwn(statuses, value)) &&
    optional('currency', value => currencies.includes(value)) &&
    optional('faults', value => Array.isArray(value) && value.every(fault => typeof fault === 'string' && Object.hasOwn(faultLabels, fault))) &&
    optional('purchaseDate', value => value === '' || validDate(value));
}

function validStamp(item) {
  return item && validDetails(item) && typeof item.id === 'string' && item.id.length <= 100 &&
    typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 80 &&
    typeof item.country === 'string' && item.country.trim().length > 0 && item.country.length <= 80 &&
    validAmount(item.price) &&
    typeof item.year === 'string' && (item.year === '' || /^(18[4-9]\d|19\d\d|20\d\d|2100)$/.test(item.year)) &&
    (item.sample
      ? typeof item.sample === 'string' && Object.hasOwn(sampleDesigns, item.sample)
      : item.status === 'wanted' && item.image === undefined ? true
      : typeof item.image === 'string' && item.image.length <= 2000000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(item.image));
}

function validCollection(items) {
  return Array.isArray(items) && items.every(validStamp);
}

function hasUniqueIds(items) {
  return new Set(items.map(item => item.id)).size === items.length;
}

function migrateCollection(items) {
  if (!Array.isArray(items)) return items;
  return items.map(item => {
    if (!item || typeof item !== 'object') return item;
    if (typeof item.quantity !== 'string' || !/^[1-9]\d*$/.test(item.quantity)) return item;
    const quantity = Number(item.quantity);
    return validCount(quantity, MAX_QUANTITY) ? { ...item, quantity } : item;
  });
}

function normalizeStamp(item) {
  const stamp = {
    id: item.id, name: item.name, country: item.country, year: item.year, price: item.price,
    currency: item.currency ?? 'USD', quantity: item.quantity ?? 1, status: item.status ?? 'owned',
    usage: item.usage ?? '', faults: Object.keys(faultLabels).filter(fault => item.faults?.includes(fault)),
    setTotal: item.setTotal ?? null, purchaseDate: item.purchaseDate ?? ''
  };
  Object.keys(textLimits).forEach(key => { stamp[key] = item[key] ?? ''; });
  optionalAmounts.forEach(key => { stamp[key] = item[key] ?? null; });
  if (item.sample) stamp.sample = item.sample;
  if (item.image) stamp.image = item.image;
  const extra = Object.fromEntries(Object.keys(item).sort()
    .filter(key => !(key === 'deletedAt' && typeof item[key] === 'number') && !Object.hasOwn(stamp, key))
    .map(key => [key, item[key]]));
  return { ...stamp, ...extra };
}

function splitTrash(items, now) {
  const trashed = items.filter(item => typeof item.deletedAt === 'number');
  return {
    stamps: items.filter(item => !trashed.includes(item)).map(normalizeStamp),
    trash: trashed.filter(item => now - item.deletedAt < TRASH_DAYS * DAY)
      .map(item => ({ ...normalizeStamp(item), deletedAt: item.deletedAt }))
  };
}

const normalized = value => value.trim().toLocaleLowerCase();
const isOwned = stamp => stamp.status !== 'wanted';

function sameIssue(a, b) {
  if (normalized(a.country) !== normalized(b.country)) return false;
  const conflicts = key => a[key] && b[key] && normalized(a[key]) !== normalized(b[key]);
  const numbers = Object.keys(catalogues);
  const hasNumber = (stamp, key) => typeof stamp[key] === 'string' && stamp[key].trim() !== '';
  if (numbers.some(key => hasNumber(a, key) && hasNumber(b, key) && normalized(a[key]) === normalized(b[key]))) return true;
  if (numbers.some(key => hasNumber(a, key) && hasNumber(b, key) && conflicts(key))) return false;
  return normalized(a.name) === normalized(b.name) &&
    !['year', 'denomination', 'colour', 'perforation', 'watermark'].some(conflicts);
}

function possibleDuplicate(a, b) {
  return sameIssue(a, b);
}

function findDuplicates(stamps) {
  const owned = stamps.filter(isOwned);
  return owned.filter(stamp => stamp.quantity > 1 || owned.some(other => other !== stamp && sameIssue(stamp, other)));
}

function planMerge(current, incoming) {
  const added = [];
  const conflicts = [];
  incoming.map(normalizeStamp).forEach(stamp => {
    const sameId = current.find(item => item.id === stamp.id);
    const existing = sameId || current.find(item => possibleDuplicate(item, stamp));
    if (!existing) {
      added.push(stamp);
      return;
    }
    const identical = sameId && JSON.stringify(normalizeStamp(existing)) === JSON.stringify(stamp);
    conflicts.push({
      incoming: stamp,
      existing,
      kind: identical ? 'identical' : sameId ? 'changed' : 'possible',
      canCombine: isOwned(stamp) === isOwned(existing) && !(stamp.usage && existing.usage && stamp.usage !== existing.usage) &&
        stamp.quantity + existing.quantity <= MAX_QUANTITY
    });
  });
  return { added, conflicts };
}

// choices[i] is 'both', 'mine', 'imported' or 'quantity' for plan.conflicts[i].
function applyMerge(current, plan, choices, newId) {
  const stamps = [...current];
  const modified = new Set();
  const reserved = new Set(plan.conflicts.filter((_, position) => choices[position] === 'mine')
    .map(({ existing }) => existing.id));
  const extra = [...plan.added];
  const report = { added: plan.added.length, skipped: 0, replaced: 0, combined: 0 };
  const idIsUsed = id => stamps.some(stamp => stamp.id === id) || extra.some(stamp => stamp.id === id);
  const unusedId = () => {
    let id;
    do { id = newId(); } while (idIsUsed(id));
    return id;
  };
  plan.conflicts.forEach(({ incoming, existing, canCombine }, position) => {
    const index = stamps.findIndex(item => item.id === existing.id);
    const choice = choices[position];
    const quantity = stamps[index].quantity + incoming.quantity;
    if (choice === 'mine') {
      report.skipped++;
    } else if (choice === 'imported' && !reserved.has(existing.id) && !modified.has(existing.id)) {
      stamps[index] = { ...incoming, id: existing.id };
      modified.add(existing.id);
      report.replaced++;
    } else if (choice === 'quantity' && canCombine && quantity <= MAX_QUANTITY &&
        isOwned(stamps[index]) === isOwned(incoming) &&
        !(stamps[index].usage && incoming.usage && stamps[index].usage !== incoming.usage) &&
        (!modified.has(existing.id) || sameIssue(stamps[index], incoming))) {
      stamps[index] = { ...stamps[index], quantity };
      modified.add(existing.id);
      report.combined++;
    } else {
      extra.push({ ...incoming, id: idIsUsed(incoming.id) ? unusedId() : incoming.id });
      report.added++;
    }
  });
  return { stamps: [...extra, ...stamps], report };
}

function currentValue(stamp) {
  const specific = { mint: stamp.mintValue, unused: stamp.unusedValue, used: stamp.usedValue }[stamp.usage];
  return specific ?? stamp.price;
}

function totals(stamps) {
  const owned = stamps.filter(isOwned);
  const sum = (items, amount) => {
    const result = {};
    items.forEach(stamp => { result[stamp.currency] = (result[stamp.currency] || 0) + amount(stamp) * stamp.quantity; });
    return result;
  };
  const costed = owned.filter(stamp => stamp.purchasePrice !== null);
  return {
    count: owned.reduce((count, stamp) => count + stamp.quantity, 0),
    countries: new Set(owned.map(stamp => normalized(stamp.country))).size,
    value: sum(owned, currentValue),
    cost: sum(costed, stamp => stamp.purchasePrice),
    costedValue: sum(costed, currentValue)
  };
}

function setProgress(stamps, name) {
  const members = stamps.filter(stamp => normalized(stamp.setName) === normalized(name));
  const distinct = [];
  members.filter(isOwned).forEach(stamp => {
    if (!distinct.some(other => sameIssue(stamp, other))) distinct.push(stamp);
  });
  return { collected: distinct.length, total: Math.max(0, ...members.map(stamp => stamp.setTotal || 0)) || null };
}

function searchText(stamp) {
  return [
    stamp.name, stamp.country, stamp.year, usages[stamp.usage] === 'Not set' ? '' : usages[stamp.usage],
    ...stamp.faults.map(fault => faultLabels[fault]),
    ...Object.keys(textLimits).map(key => stamp[key]),
    ...Object.entries(catalogues).filter(([key]) => stamp[key]).map(([key, label]) => `${label} ${stamp[key]}`)
  ].join(' ').toLocaleLowerCase();
}

function withoutPrivateDetails(stamp) {
  const keys = new Set([
    'id', 'name', 'country', 'year', 'price', 'sample', 'image', 'currency', 'quantity', 'status', 'usage',
    'faults', 'setTotal', 'purchaseDate', ...Object.keys(textLimits), ...optionalAmounts
  ]);
  const shared = Object.fromEntries(Object.entries(stamp).filter(([key]) => keys.has(key)));
  return { ...shared, purchasePrice: null, purchaseDate: '', seller: '', notes: '' };
}

function csvCell(value) {
  let text = String(value ?? '');
  // Stop spreadsheet apps from running text as a formula.
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(stamps) {
  const columns = [
    ['Name', stamp => stamp.name], ['Country', stamp => stamp.country], ['Year', stamp => stamp.year],
    ['List', stamp => statuses[stamp.status]], ['Quantity', stamp => stamp.quantity],
    ['Mint/used', stamp => stamp.usage && usages[stamp.usage]], ['Condition', stamp => stamp.condition],
    ['Faults', stamp => stamp.faults.map(fault => faultLabels[fault]).join('; ')],
    ...Object.entries(catalogues).map(([key, label]) => [label, stamp => stamp[key]]),
    ['Denomination', stamp => stamp.denomination], ['Colour', stamp => stamp.colour],
    ['Perforation', stamp => stamp.perforation], ['Watermark', stamp => stamp.watermark], ['Theme', stamp => stamp.theme],
    ['Set', stamp => stamp.setName], ['Stamps in set', stamp => stamp.setTotal],
    ['Currency', stamp => stamp.currency], ['General estimate (each)', stamp => stamp.price],
    ['Mint benchmark (each)', stamp => stamp.mintValue], ['Unused benchmark (each)', stamp => stamp.unusedValue],
    ['Used benchmark (each)', stamp => stamp.usedValue], ['Estimate used in totals (each)', currentValue],
    ['Purchase price (each)', stamp => stamp.purchasePrice], ['Purchase date', stamp => stamp.purchaseDate],
    ['Seller', stamp => stamp.seller], ['Notes', stamp => stamp.notes]
  ];
  const rows = [columns.map(([heading]) => heading), ...stamps.map(stamp => columns.map(([, value]) => value(stamp)))];
  return `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

function lookupLinks({ country, year, denomination }) {
  const terms = [country, year, denomination].map(value => value.trim()).filter(Boolean).join(' ');
  if (!country.trim()) return [];
  return [['Colnect', 'site:colnect.com '], ['StampWorld', 'site:stampworld.com '], ['the web', '']]
    .map(([label, site]) => ({ label, url: `https://www.google.com/search?q=${encodeURIComponent(`${site}${terms} stamp`)}` }));
}

function backupDue(meta, storageRatio, now) {
  if (!meta.changes || now < meta.snoozeUntil) return false;
  return storageRatio >= STORAGE_WARNING || meta.changes >= 10 || now - meta.dirtySince >= 14 * DAY;
}

const collection = {
  sampleDesigns, validStamp, validCollection, hasUniqueIds, migrateCollection, usages, statuses, faultLabels, catalogues, textLimits, optionalAmounts,
  DAY, STORAGE_LIMIT, STORAGE_WARNING, normalizeStamp, splitTrash, isOwned, sameIssue, findDuplicates, planMerge, applyMerge,
  currentValue, totals, setProgress, searchText, withoutPrivateDetails, toCsv, lookupLinks, backupDue
};

if (typeof module !== 'undefined' && module.exports) module.exports = collection;
if (typeof window !== 'undefined') window.PostmarkCollection = collection;
})();
