'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('manifest identity follows the GitHub Pages app start URL', () => {
  const manifestPath = path.join(__dirname, '..', 'manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const manifestUrl = new URL(
    'https://charles2ke.github.io/glue/manifest.webmanifest'
  );

  assert.equal(Object.hasOwn(manifest, 'id'), false);
  assert.equal(
    new URL(manifest.start_url, manifestUrl).href,
    'https://charles2ke.github.io/glue/'
  );
  assert.equal(
    new URL(manifest.scope, manifestUrl).href,
    'https://charles2ke.github.io/glue/'
  );
});
