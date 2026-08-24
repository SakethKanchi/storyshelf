const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8')
);

test('manifest uses Firefox-compatible MV3 background scripts', () => {
  assert.ok(manifest.permissions.includes('tabs'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.background, { scripts: ['src/background.js'] });
  assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, '109.0');
  assert.ok(!('service_worker' in manifest.background));
});

test('content scripts are restricted to Webnovel top-level pages', () => {
  const content = manifest.content_scripts[0];
  assert.deepEqual(content.matches, [
    'https://www.webnovel.com/*',
    'https://m.webnovel.com/*',
  ]);
  assert.equal(manifest.action.default_popup, 'src/popup.html');
  assert.ok(content.js.includes('src/library-entry.js'));
  assert.ok(!content.js.includes('src/book-enhancer.js'));
  assert.ok(content.js.includes('src/page-layouts.js'));
  assert.ok(content.js.includes('src/filter-rules.js'));
  assert.ok(content.js.indexOf('src/filter-rules.js') < content.js.indexOf('src/list-filter.js'));
  assert.equal(content.run_at, 'document_idle');
});
