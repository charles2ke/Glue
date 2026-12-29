'use strict';

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(error => console.error('Offline use is unavailable', error));
}

// Reference list of famously rare stamps. Counts and sale figures are approximate
// and drawn from widely reported public sources; some references differ.
const rareStamps = [
  { name: 'British Guiana 1c Magenta', country: 'British Guiana', region: 'Americas', year: 1856, copies: 1, copiesLabel: 'Only 1 known', sale: '$8.3 million at auction, 2021', symbol: '⚓\uFE0E', colors: ['#e9cfd3', '#9c4a5d'], story: 'Printed locally in Georgetown when a shipment of stamps from Britain ran short. The single surviving copy is widely considered the most famous stamp in the world.' },
  { name: 'Treskilling Yellow', country: 'Sweden', region: 'Europe', year: 1855, copies: 1, copiesLabel: 'Only 1 known', sale: 'More than $2 million, 1996', symbol: '♛', colors: ['#f1e3b5', '#9a7a2c'], story: 'A 3-skilling stamp printed in yellow by mistake instead of its usual blue-green. The only known copy was found by a schoolboy in 1886.' },
  { name: 'Alexandria “Blue Boy”', country: 'United States', region: 'Americas', year: 1846, copies: 1, copiesLabel: 'Only 1 known', symbol: '✉', colors: ['#d6e0ec', '#4f6c8f'], story: 'A postmaster’s provisional from Alexandria, Virginia, printed on blue paper. The only known example survives on a cover found among a bundle of old love letters.' },
  { name: '1c Benjamin Franklin Z Grill', country: 'United States', region: 'Americas', year: 1868, copies: 2, copiesLabel: 'Only 2 known', sale: '$935,000, 1998', symbol: '✦', colors: ['#d5e3e6', '#3f6f78'], story: 'Stamped with a short-lived “Z” grill pattern meant to stop stamps being cleaned and reused. One of the two known copies is held by the New York Public Library.' },
  { name: 'Baden 9 Kreuzer Error', country: 'Baden (Germany)', region: 'Europe', year: 1851, copies: 4, copiesLabel: 'About 4 or 5 known', symbol: '❦', colors: ['#d4e6dc', '#4c7d66'], story: 'The 9-kreuzer value was accidentally printed on the blue-green paper meant for the 6-kreuzer stamp instead of its usual rose paper.' },
  { name: 'Hawaiian Missionaries 2¢', country: 'Hawaii', region: 'Oceania', year: 1851, copies: 20, copiesLabel: 'Fewer than 20 known', symbol: '✿', colors: ['#d9e4f0', '#4a6a96'], story: 'Hawaii’s first stamps, named for the missionaries who used them to send letters home. They were printed on thin paper, and few survived.' },
  { name: 'Mauritius “Post Office”', country: 'Mauritius', region: 'Africa', year: 1847, copies: 27, copiesLabel: 'About 27 known', symbol: '♔', colors: ['#f0d9cc', '#b0603f'], story: 'Among the first stamps issued in the British Empire outside Britain, famous for the words “Post Office” engraved where later issues read “Post Paid”.' },
  { name: 'Red Revenue Small One Dollar', country: 'China', region: 'Asia', year: 1897, copies: 32, copiesLabel: 'About 32 known', symbol: '◈', colors: ['#f1d6cf', '#b23f2c'], story: 'Revenue stamps overprinted for postal use. The small “one dollar” overprint was quickly withdrawn, leaving only a few dozen copies.' },
  { name: 'Inverted Jenny', country: 'United States', region: 'Americas', year: 1918, copies: 100, copiesLabel: '100 printed (one sheet)', sale: 'About $2 million for one stamp, 2023', symbol: '✈', colors: ['#e7dcef', '#6b4f8a'], story: 'A single sheet of 24-cent airmail stamps was printed with the Curtiss JN-4 biplane upside down and sold at a Washington, D.C. post office.' }
];

const $ = id => document.getElementById(id);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function rareCard(stamp, index) {
  const article = element('article', 'stamp-card rare-card');
  const image = element('div', 'stamp-image');
  const face = element('div', 'rare-face');
  face.setAttribute('role', 'img');
  face.setAttribute('aria-label', `Illustration for ${stamp.name}`);
  face.style.setProperty('--face', stamp.colors[0]);
  face.style.setProperty('--ink', stamp.colors[1]);
  face.append(element('small', '', stamp.country.toLocaleUpperCase()), element('span', '', stamp.symbol), element('small', '', String(stamp.year)));
  image.append(element('span', 'number', `NO. ${String(index + 1).padStart(2, '0')}`), face);
  const details = element('div', 'stamp-details');
  const meta = element('div', 'stamp-meta');
  meta.append(element('span', '', stamp.country), element('span', '', `${stamp.region} · ${stamp.year}`));
  const story = element('p', 'rare-story', stamp.story);
  const bottom = element('div', 'stamp-bottom rare-bottom');
  bottom.append(element('span', 'rare-copies', stamp.copiesLabel));
  if (stamp.sale) bottom.append(element('span', 'rare-sale', stamp.sale));
  details.append(meta, element('h3', '', stamp.name), story, bottom);
  article.append(image, details);
  return article;
}

function renderRare() {
  const query = $('rare-search').value.trim().toLocaleLowerCase();
  const region = $('rare-region').value;
  const sort = $('rare-sort').value;
  const visible = rareStamps
    .filter(stamp => region === 'all' || stamp.region === region)
    .filter(stamp => `${stamp.name} ${stamp.country} ${stamp.region} ${stamp.year}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => sort === 'oldest' ? a.year - b.year
      : sort === 'name' ? a.name.localeCompare(b.name)
      : a.copies - b.copies || a.year - b.year);
  $('rare-results').textContent = `${visible.length} RARE ${visible.length === 1 ? 'STAMP' : 'STAMPS'}${query || region !== 'all' ? ' FOUND' : ''}`;
  $('rare-empty').hidden = visible.length > 0;
  const grid = element('div', 'stamp-grid');
  visible.forEach((stamp, index) => grid.append(rareCard(stamp, index)));
  $('rare-list').replaceChildren(...(visible.length ? [grid] : []));
}

['rare-search', 'rare-region', 'rare-sort'].forEach(id => $(id).addEventListener(id === 'rare-search' ? 'input' : 'change', renderRare));
renderRare();
