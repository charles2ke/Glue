'use strict';

const STORAGE_KEY = 'postmark-collection-v1';
const META_KEY = 'postmark-meta-v1';
const samples = [
  { id: 'sample-japan', name: 'Mount Fuji', country: 'Japan', year: '1962', price: 18, sample: 'japan' },
  { id: 'sample-france', name: 'Fleurs de France', country: 'France', year: '1959', price: 24, sample: 'france' },
  { id: 'sample-italy', name: 'The Italian Coast', country: 'Italy', year: '1973', price: 32, sample: 'italy' },
  { id: 'sample-britain', name: 'Garden Birds', country: 'United Kingdom', year: '1966', price: 15, sample: 'britain' },
  { id: 'sample-usa', name: 'Desert Blooms', country: 'United States', year: '1981', price: 12, sample: 'usa' },
  { id: 'sample-switzerland', name: 'Alpine Wanderings', country: 'Switzerland', year: '1967', price: 45, sample: 'switzerland' }
];
const {
  sampleDesigns, validStamp, validCollection, hasUniqueIds, migrateCollection, usages, faultLabels, catalogues, textLimits, optionalAmounts,
  DAY, STORAGE_LIMIT, STORAGE_WARNING, normalizeStamp, splitTrash, isOwned, findDuplicates, planMerge, applyMerge,
  currentValue, totals, setProgress, searchText, withoutPrivateDetails, toCsv, lookupLinks, backupDue
} = window.PostmarkCollection;
const $ = id => document.getElementById(id);
let stamps;
let trash = [];
let meta;
let selectedStamp;
let editingStamp;
let pendingImport;
let toastTimer;
let collectionLoadFailed = false;

function sampleImage(key) {
  const [background, ink, title, symbol, value] = sampleDesigns[key];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="270" viewBox="0 0 220 270"><rect x="4" y="4" width="212" height="262" fill="#faf8ef" stroke="#faf8ef" stroke-width="8" stroke-dasharray="4 5"/><rect x="17" y="17" width="186" height="236" fill="${background}" stroke="${ink}"/><rect x="24" y="24" width="172" height="222" fill="none" stroke="${ink}" opacity=".5"/><text x="110" y="48" text-anchor="middle" fill="${ink}" font-family="serif" font-size="12" letter-spacing="2">${title}</text><circle cx="110" cy="130" r="63" fill="${ink}" opacity=".12"/><text x="110" y="161" text-anchor="middle" fill="${ink}" font-family="serif" font-size="100">${symbol}</text><path d="M37 200 Q75 177 110 200 T183 200" fill="none" stroke="${ink}" opacity=".6"/><text x="110" y="232" text-anchor="middle" fill="${ink}" font-family="serif" font-size="18" letter-spacing="4">${value} POSTAGE</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function notify(message, action) {
  const toast = $('toast');
  toast.textContent = message;
  if (action) {
    const button = element('button', '', action.label);
    button.type = 'button';
    button.addEventListener('click', () => {
      toast.classList.remove('visible');
      action.run();
    });
    toast.append(button);
  }
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (toast.contains(document.activeElement)) focusList();
    toast.classList.remove('visible');
  }, action ? 10000 : 5000);
}

function focusList() {
  $('results-label').focus();
}

function loadCollection() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return samples.map(normalizeStamp);
    const raw = JSON.parse(stored);
    const parsed = migrateCollection(raw);
    if (Array.isArray(raw) && raw.some((item, index) =>
      item !== parsed[index] && typeof item.deletedAt === 'number')) {
      throw new Error('Ambiguous legacy deletion field');
    }
    if (validCollection(parsed)) {
      const loaded = splitTrash(parsed, Date.now());
      trash = loaded.trash;
      return loaded.stamps;
    }
  } catch (error) {
    console.error('Unable to load collection', error);
  }
  collectionLoadFailed = true;
  notify('Could not load the saved collection. Your saved data has not been changed. Reload the page before making changes.');
  return [];
}

function loadMeta() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(META_KEY));
  } catch (error) {
    console.error('Unable to load backup history', error);
  }
  // Collections saved before backups were tracked are treated as not backed up.
  const defaults = { changes: stamps.some(stamp => !stamp.sample) ? 1 : 0, dirtySince: 0, lastBackup: 0, snoozeUntil: 0 };
  return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, Number.isFinite(saved?.[key]) ? saved[key] : value]));
}

function saveMeta(changes) {
  meta = { ...meta, ...changes };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch (error) {
    console.error('Unable to save backup history', error);
  }
  renderStorage();
}

function saveCollection(next, nextTrash = trash, onError = notify) {
  if (collectionLoadFailed) {
    onError('Not saved: the saved collection could not be loaded. Reload the page before making changes.');
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next, ...nextTrash]));
  } catch (error) {
    console.error('Unable to save collection', error);
    onError('Not saved: your browser storage is full or unavailable. Your collection has not been changed. Download a backup, then empty the trash or remove some stamps to make space.');
    return false;
  }
  stamps = next;
  trash = nextTrash;
  saveMeta({ changes: meta.changes + 1, dirtySince: meta.changes ? meta.dirtySince : Date.now() });
  render();
  return true;
}

function storageRatio() {
  let used = 0;
  try {
    // Every site on this origin shares the same limit, so count every key.
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      used += key.length + localStorage.getItem(key).length;
    }
  } catch (error) {
    console.error('Unable to measure storage', error);
  }
  return used / STORAGE_LIMIT;
}

function renderStorage() {
  const ratio = storageRatio();
  const megabytes = ratio * STORAGE_LIMIT / 1024 / 1024;
  $('storage-meter').value = Math.min(100, ratio * 100);
  $('storage-label').textContent = `Browser storage: about ${megabytes.toFixed(1)} of 5 MB used${ratio >= STORAGE_WARNING ? '. Almost full!' : ''}`;
  $('backup-reminder').hidden = !backupDue(meta, ratio, Date.now());
  $('backup-text').textContent = `${ratio >= STORAGE_WARNING ? 'Browser storage is almost full. ' : ''}${meta.lastBackup
    ? `Your last full backup was started on ${new Date(meta.lastBackup).toLocaleDateString()}, and your collection has changed since.`
    : 'No full backup has been recorded in this browser.'} Clearing browser data would erase your collection.`;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function money(value, currency, options) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, ...options }).format(value);
}

function moneyTotals(amounts) {
  return Object.entries(amounts).map(([currency, value]) => money(value, currency)).join(' + ') || money(0, 'USD');
}

function stampImage(stamp) {
  if (!stamp.sample && !stamp.image) return element('span', 'no-photo', 'No photo yet');
  const img = document.createElement('img');
  img.src = stamp.sample ? sampleImage(stamp.sample) : stamp.image;
  img.alt = `Stamp: ${stamp.name}`;
  return img;
}

function catalogueText(stamp) {
  return Object.entries(catalogues).filter(([key]) => stamp[key]).map(([key, label]) => `${label} ${stamp[key]}`).join(' · ');
}

function printDetails(stamp) {
  const list = element('dl', 'print-details');
  [
    ['Condition', stamp.condition], ['Faults', stamp.faults.map(fault => faultLabels[fault]).join(', ')],
    ['Denomination', stamp.denomination], ['Colour', stamp.colour], ['Perforation', stamp.perforation],
    ['Watermark', stamp.watermark], ['Theme', stamp.theme], ['Set', stamp.setName]
  ].filter(([, value]) => value).forEach(([label, value]) => list.append(element('dt', '', label), element('dd', '', value)));
  return list;
}

function actionButton(text, label, onClick, className) {
  const button = element('button', className, text);
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function removeStamp(stamp) {
  if (Object.hasOwn(stamp, 'deletedAt') && typeof stamp.deletedAt !== 'number') {
    notify('This stamp has legacy deletion data and cannot be removed until that data is reviewed. Your stamp has not been changed.');
    return;
  }
  if (collectionLoadFailed) {
    notify('Not saved: the saved collection could not be loaded. Reload the page before making changes.');
    return;
  }
  const index = stamps.indexOf(stamp);
  const remaining = stamps.filter(item => item !== stamp);
  const trashed = { ...stamp, deletedAt: Date.now() };
  while (trash.some(item => item.id === trashed.id)) trashed.id = crypto.randomUUID();
  if (!saveCollection(remaining, [trashed, ...trash], () => {})) {
    // The trash needs a little space of its own, so a completely full browser needs a way out.
    if (confirm(`There is no storage space left to keep “${stamp.name}” in the trash. Delete it forever instead? This cannot be undone.`) &&
        saveCollection(remaining)) notify('Deleted permanently.');
    return;
  }
  notify(`“${stamp.name}” moved to the trash.`, { label: 'Undo', run: () => restoreStamp(trashed.id, index) });
  $('toast').querySelector('button').focus();
}

function restoreStamp(id, index = 0) {
  const trashed = trash.find(item => item.id === id);
  if (!trashed) return;
  const stamp = normalizeStamp(trashed);
  // The same record may have been imported again while this one was in the trash.
  if (stamps.some(item => item.id === id)) stamp.id = crypto.randomUUID();
  if (!saveCollection([...stamps.slice(0, index), stamp, ...stamps.slice(index)], trash.filter(item => item !== trashed))) return;
  notify(`“${stamp.name}” restored.`);
  focusList();
}

function deleteForever(items, question) {
  if (!confirm(question)) return;
  if (saveCollection(stamps, trash.filter(item => !items.includes(item)))) {
    notify('Deleted permanently.');
    focusList();
  }
}

function card(stamp, index) {
  const article = element('article', 'stamp-card');
  const image = element('div', 'stamp-image');
  const number = element('span', 'number', `NO. ${String(index + 1).padStart(2, '0')}`);
  image.append(number, stampImage(stamp));
  const details = element('div', 'stamp-details');
  const meta = element('div', 'stamp-meta');
  meta.append(element('span', '', stamp.country), element('span', '', stamp.sample ? `EXAMPLE${stamp.year ? ` · ${stamp.year}` : ''}` : stamp.year));
  const title = element('h3', '', stamp.name);
  const bottom = element('div', 'stamp-bottom');
  const actions = element('div', 'card-actions');
  if (typeof stamp.deletedAt === 'number') {
    actions.append(
      actionButton('Restore', `Restore ${stamp.name}`, () => restoreStamp(stamp.id)),
      actionButton('Delete forever', `Delete ${stamp.name} forever`, () => deleteForever([stamp], `Delete “${stamp.name}” forever? This cannot be undone.`), 'delete')
    );
  } else {
    const edit = actionButton('Edit', `Edit ${stamp.name}`, () => openStampDialog(stamp));
    edit.id = `edit-${stamp.id}`;
    actions.append(
      actionButton('Request physical ↗', `Request a physical ${stamp.name} stamp`, () => {
        selectedStamp = stamp;
        $('order-stamp').textContent = stamp.name;
        $('order-form').reset();
        $('order-dialog').showModal();
      }),
      edit,
      actionButton('×', `Remove ${stamp.name}`, () => removeStamp(stamp), 'delete')
    );
  }
  const badges = element('div', 'badges');
  [
    stamp.status === 'wanted' && 'Wanted', stamp.status === 'swap' && 'For swap',
    stamp.quantity > 1 && `×${stamp.quantity}`, stamp.usage && usages[stamp.usage]
  ].filter(Boolean).forEach(text => badges.append(element('span', '', text)));
  const price = element('span', 'stamp-price');
  price.append(element('small', '', 'Est. '), money(currentValue(stamp), stamp.currency));
  bottom.append(price, actions);
  details.append(meta, title, badges);
  if (catalogueText(stamp)) details.append(element('p', 'catalogue-numbers', catalogueText(stamp)));
  details.append(printDetails(stamp), bottom);
  article.append(image, details);
  return article;
}

function groupName(stamp, grouping) {
  if (grouping === 'none') return '';
  if (grouping === 'country') return stamp.country.trim();
  if (grouping === 'price') {
    const value = currentValue(stamp);
    const whole = amount => money(amount, stamp.currency, { maximumFractionDigits: 0 });
    return value < 25 ? `Under ${whole(25)}` : value < 100 ? `${whole(25)} to under ${whole(100)}` : `${whole(100)} and above`;
  }
  if (grouping === 'usage') return stamp.usage ? usages[stamp.usage] : 'Mint or used not set';
  if (grouping === 'set') return stamp.setName.trim() || 'Not in a set';
  return stamp[grouping].trim() || `No ${grouping} recorded`;
}

function groupTitle(group, grouping) {
  if (grouping !== 'set' || !group.stamps[0].setName.trim()) return group.name;
  const { collected, total } = setProgress(stamps, group.name);
  return `${group.name}: ${total ? `${collected} of ${total}` : collected} collected`;
}

function stampsInView(view) {
  if (view === 'trash') return trash;
  if (view === 'duplicates') return findDuplicates(stamps);
  if (view === 'owned') return stamps.filter(isOwned);
  if (view === 'swap' || view === 'wanted') return stamps.filter(stamp => stamp.status === view);
  return stamps;
}

function render() {
  const summary = totals(stamps);
  $('stamp-count').textContent = summary.count;
  $('country-count').textContent = summary.countries;
  $('total-value').textContent = moneyTotals(summary.value);
  $('cost-summary').hidden = Object.keys(summary.cost).length === 0;
  $('cost-summary').textContent = `Stamps with a purchase price: paid ${moneyTotals(summary.cost)}, now estimated at ${moneyTotals(summary.costedValue)}.`;
  const query = $('search').value.trim().toLocaleLowerCase();
  const view = $('view').value || 'all';
  const visible = stampsInView(view).filter(stamp => searchText(stamp).includes(query));
  $('results-label').textContent = `${visible.length} ${visible.length === 1 ? 'STAMP' : 'STAMPS'}${query || view !== 'all' ? ' FOUND' : ' LISTED'}`;
  $('empty-state').hidden = visible.length > 0;
  $('trash-info').hidden = view !== 'trash' || trash.length === 0;
  const list = $('stamp-list');
  list.replaceChildren();
  const grouping = $('group-by').value || 'none';
  const groups = new Map();
  visible.forEach(stamp => {
    const name = groupName(stamp, grouping);
    const key = name.toLocaleLowerCase();
    if (!groups.has(key)) groups.set(key, { name, stamps: [] });
    groups.get(key).stamps.push(stamp);
  });
  let index = 0;
  for (const group of groups.values()) {
    if (group.name) list.append(element('h3', 'group-title', groupTitle(group, grouping)));
    const grid = element('div', 'stamp-grid');
    group.stamps.forEach(stamp => grid.append(card(stamp, index++)));
    list.append(grid);
  }
}

function compressImage(image) {
  const canvas = document.createElement('canvas');
  let result;
  // Aim for about 150 KB so that a collection fits many photos in browser storage.
  for (const [size, quality] of [[1000, 0.8], [1000, 0.6], [800, 0.6], [600, 0.5]]) {
    const scale = Math.min(1, size / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    result = canvas.toDataURL('image/jpeg', quality);
    if (result.length <= 150 * 1024) break;
  }
  return result;
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024) {
      reject(new Error('Choose a JPG, PNG or WebP image smaller than 25 MB.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(compressImage(image));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image could not be opened. Please choose another photo.'));
    };
    image.src = url;
  });
}

const formFields = ['name', 'country', 'year', 'price', 'currency', 'quantity', 'status', 'usage', 'setTotal', 'purchaseDate', ...Object.keys(textLimits), ...optionalAmounts];
const faultBoxes = [...document.querySelectorAll('input[name="faults"]')];

function updatePhotoRequired() {
  $('photo').required = $('status').value !== 'wanted' && !editingStamp?.image && !editingStamp?.sample;
}

function updatePhotoLabel() {
  $('photo-label').textContent = $('photo').files[0]?.name || (editingStamp?.image || editingStamp?.sample ? 'Change photo' : 'Upload or take a photo');
}

function updateLookup() {
  const links = lookupLinks({ country: $('country').value, year: $('year').value, denomination: $('denomination').value });
  $('lookup-hint').textContent = links.length ? 'Search (opens Google in a new tab):' : 'Enter a country to search catalogues.';
  $('lookup-links').replaceChildren(...links.map(({ label, url }) => {
    const link = element('a', '', label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }));
}

function openStampDialog(stamp) {
  editingStamp = stamp;
  $('stamp-form').reset();
  const values = stamp || { quantity: 1, currency: 'USD', status: 'owned' };
  formFields.forEach(key => { $(key).value = values[key] ?? ''; });
  faultBoxes.forEach(box => { box.checked = Boolean(stamp?.faults.includes(box.value)); });
  $('stamp-form').querySelectorAll('details').forEach(section => { section.open = false; });
  $('stamp-error').textContent = '';
  $('stamp-heading').textContent = stamp ? 'Edit stamp' : 'Add a stamp';
  $('stamp-submit').textContent = stamp ? 'Save changes' : 'Add stamp';
  updatePhotoLabel();
  updatePhotoRequired();
  updateLookup();
  $('stamp-dialog').showModal();
}

function readForm() {
  const fields = Object.fromEntries(formFields.map(key => [key, $(key).value.trim()]));
  ['price', 'quantity'].forEach(key => { fields[key] = Number(fields[key]); });
  ['setTotal', ...optionalAmounts].forEach(key => { fields[key] = fields[key] === '' ? null : Number(fields[key]); });
  fields.faults = faultBoxes.filter(box => box.checked).map(box => box.value);
  return fields;
}

['add-button', 'intro-add', 'empty-add'].forEach(id => $(id).addEventListener('click', () => openStampDialog()));
['share-button', 'sidebar-share'].forEach(id => $(id).addEventListener('click', () => {
  $('share-error').textContent = '';
  $('share-dialog').showModal();
}));
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
$('search').addEventListener('input', render);
$('group-by').addEventListener('change', render);
$('view').addEventListener('change', render);
$('photo').addEventListener('change', updatePhotoLabel);
$('status').addEventListener('change', updatePhotoRequired);
['country', 'year', 'denomination'].forEach(id => $(id).addEventListener('input', updateLookup));
// Browsers cannot point to an invalid field inside a closed section.
$('stamp-form').addEventListener('invalid', event => {
  const section = event.target.closest('details');
  if (section) section.open = true;
}, true);
$('print-button').addEventListener('click', () => window.print());
$('empty-trash').addEventListener('click', () => deleteForever(trash, 'Delete everything in the trash forever? This cannot be undone.'));
$('backup-button').addEventListener('click', () => {
  if (downloadBackup()) notify('Backup download started. Check that the file was saved.');
  focusList();
});
$('backup-later').addEventListener('click', () => {
  saveMeta({ snoozeUntil: Date.now() + 7 * DAY });
  focusList();
});

$('stamp-form').addEventListener('submit', async event => {
  event.preventDefault();
  const dialog = $('stamp-dialog');
  const controls = [...$('stamp-form').querySelectorAll('button, input, select, textarea')];
  const previouslyDisabled = controls.map(control => control.disabled);
  const preventCancel = event => event.preventDefault();
  controls.forEach(control => control.disabled = true);
  dialog.addEventListener('cancel', preventCancel);
  $('stamp-error').textContent = '';
  try {
    const file = $('photo').files[0];
    const stamp = normalizeStamp({ ...editingStamp, id: editingStamp?.id ?? crypto.randomUUID(), ...readForm() });
    if (file) {
      stamp.image = await readImage(file);
      delete stamp.sample;
    }
    if (!validStamp(stamp)) throw new Error('Please check your stamp details and try again.');
    const next = editingStamp ? stamps.map(item => item.id === stamp.id ? stamp : item) : [stamp, ...stamps];
    if (saveCollection(next, trash, message => { $('stamp-error').textContent = message; })) {
      dialog.close();
      notify(`${editingStamp ? 'Your changes have been saved.' : 'Your stamp has been added.'}${storageRatio() >= STORAGE_WARNING ? ' Browser storage is almost full, so download a backup soon.' : ''}`);
      if (editingStamp) ($(`edit-${stamp.id}`) || $('results-label')).focus();
    }
  } catch (error) {
    $('stamp-error').textContent = error.message || 'Could not add this stamp.';
  } finally {
    dialog.removeEventListener('cancel', preventCancel);
    controls.forEach((control, index) => control.disabled = previouslyDisabled[index]);
  }
});

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function collectionFile(items) {
  return JSON.stringify({ format: 'postmark-collection', version: 1, stamps: items }, null, 2);
}

function recordBackup() {
  saveMeta({ changes: 0, dirtySince: 0, lastBackup: Date.now(), snoozeUntil: 0 });
}

function downloadBackup() {
  if (collectionLoadFailed) {
    notify('Backup unavailable: the saved collection could not be loaded.');
    return false;
  }
  download(`postmark-backup-${new Date().toISOString().slice(0, 10)}.json`, collectionFile(stamps), 'application/json');
  recordBackup();
  return true;
}

$('export-button').addEventListener('click', () => {
  if (collectionLoadFailed) {
    $('share-error').textContent = 'Export unavailable: the saved collection could not be loaded.';
    return;
  }
  const scope = $('export-scope').value;
  const format = $('export-format').value;
  const items = scope === 'all' ? stamps : stampsInView(scope).map(withoutPrivateDetails);
  if (scope !== 'all' && items.length === 0) {
    $('share-error').textContent = 'There are no stamps in that list yet.';
    return;
  }
  const filename = `postmark-${scope === 'all' ? 'collection' : `${scope}-list`}.${format}`;
  if (format === 'csv') download(filename, toCsv(items), 'text/csv;charset=utf-8');
  else download(filename, collectionFile(items), 'application/json');
  if (scope === 'all' && format === 'json') recordBackup();
  $('share-dialog').close();
  notify('Download started.');
});

function importMode() {
  return document.querySelector('input[name="import-mode"]:checked').value;
}

function updateImportMode() {
  const replacing = importMode() === 'replace';
  $('replace-warning').hidden = !replacing;
  $('conflicts').hidden = replacing || pendingImport.plan.conflicts.length === 0;
}

const conflictKinds = {
  identical: 'Exact copy of a stamp you have',
  changed: 'Same record with different details',
  possible: 'Looks like a stamp you have'
};

function conflictRow({ incoming, existing, kind, canCombine }) {
  const row = element('div', 'conflict');
  const text = element('div', 'conflict-text');
  const describe = stamp => [stamp.name, stamp.year, stamp.usage && usages[stamp.usage], `×${stamp.quantity}`, stamp.status === 'wanted' && 'Wanted', catalogueText(stamp)].filter(Boolean).join(' · ');
  text.append(element('strong', '', conflictKinds[kind]), element('span', '', `Yours: ${describe(existing)}`), element('span', '', `Imported: ${describe(incoming)}`));
  const select = element('select');
  select.setAttribute('aria-label', `What to do with imported ${incoming.name}`);
  [['both', 'Keep both'], ['mine', 'Keep mine'], ['imported', 'Use imported'], canCombine && ['quantity', 'Add to my quantity']]
    .filter(Boolean).forEach(([value, label]) => {
      const option = element('option', '', label);
      option.value = value;
      select.append(option);
    });
  select.value = kind === 'identical' ? 'mine' : 'both';
  row.append(stampImage(existing), stampImage(incoming), text, select);
  return row;
}

function openImportDialog(imported) {
  const plan = planMerge(stamps, imported);
  pendingImport = { imported: imported.map(normalizeStamp), plan };
  $('import-form').reset();
  $('import-error').textContent = '';
  $('import-summary').textContent = `This file has ${imported.length} ${imported.length === 1 ? 'stamp' : 'stamps'}: ${plan.added.length} new and ${plan.conflicts.length} that may match yours.`;
  $('conflict-list').replaceChildren(...plan.conflicts.map(conflictRow));
  updateImportMode();
  $('import-dialog').showModal();
}

document.querySelectorAll('input[name="import-mode"]').forEach(input => input.addEventListener('change', updateImportMode));
$('conflict-all').addEventListener('change', () => {
  const choice = $('conflict-all').value;
  $('conflict-list').querySelectorAll('select').forEach(select => {
    if ([...select.options].some(option => option.value === choice)) select.value = choice;
  });
});

$('import-form').addEventListener('submit', event => {
  event.preventDefault();
  const { imported, plan } = pendingImport;
  if ($('import-backup').checked && !downloadBackup()) return;
  const showError = message => { $('import-error').textContent = message; };
  if (importMode() === 'replace') {
    if (!saveCollection(imported, trash, showError)) return;
    notify(`Collection replaced with ${imported.length} imported ${imported.length === 1 ? 'stamp' : 'stamps'}.`);
  } else {
    const choices = [...$('conflict-list').querySelectorAll('select')].map(select => select.value);
    const { stamps: merged, report } = applyMerge(stamps, plan, choices, () => crypto.randomUUID());
    if (!saveCollection(merged, trash, showError)) return;
    notify(`Import finished: ${report.added} added, ${report.combined} added to quantity, ${report.replaced} updated from the file, ${report.skipped} kept as yours.`);
  }
  $('import-dialog').close();
});

$('import-button').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('This collection file is too large.');
    const data = JSON.parse(await file.text());
    const imported = migrateCollection(data?.stamps);
    if (data?.format !== 'postmark-collection' || data.version !== 1 ||
        !validCollection(imported) || !hasUniqueIds(imported) ||
        imported.some(stamp => typeof stamp.deletedAt === 'number')) {
      throw new Error('This is not a valid Postmark collection.');
    }
    openImportDialog(imported);
  } catch (error) {
    notify(error instanceof SyntaxError ? 'This is not a valid collection file.' : error.message);
  } finally {
    event.target.value = '';
  }
});

$('order-form').addEventListener('submit', event => {
  event.preventDefault();
  const subject = `Physical stamp enquiry: ${selectedStamp.name}`;
  const body = `Hello,\n\nI would like to enquire about purchasing a physical ${selectedStamp.name} stamp from ${selectedStamp.country}.\n\nMy delivery details:\n${$('delivery').value.trim()}\n\nPlease let me know the availability, price, and shipping options. Thank you.`;
  window.location.href = `mailto:${encodeURIComponent($('seller-email').value.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  $('order-dialog').close();
});

stamps = loadCollection();
meta = loadMeta();
render();
renderStorage();

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(error => console.error('Offline use is unavailable', error));
}
