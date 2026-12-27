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

function validStamp(item) {
  return item && typeof item.id === 'string' && item.id.length <= 100 &&
    typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 80 &&
    typeof item.country === 'string' && item.country.trim().length > 0 && item.country.length <= 80 &&
    typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0 && item.price <= 1000000 &&
    typeof item.year === 'string' && (item.year === '' || /^(18[4-9]\d|19\d\d|20\d\d|2100)$/.test(item.year)) &&
    (item.sample
      ? typeof item.sample === 'string' && Object.hasOwn(sampleDesigns, item.sample)
      : typeof item.image === 'string' && item.image.length <= 2000000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(item.image));
}

function validCollection(items) {
  return Array.isArray(items) && items.every(validStamp);
}

function hasUniqueIds(items) {
  return new Set(items.map(item => item.id)).size === items.length;
}

const collection = { sampleDesigns, validStamp, validCollection, hasUniqueIds };

if (typeof module !== 'undefined' && module.exports) module.exports = collection;
if (typeof window !== 'undefined') window.PostmarkCollection = collection;
})();
