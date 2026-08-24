const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

test('background opens the extension library for runtime messages', async () => {
  let onMessage;
  let created = null;
  const context = {
    browser: {
      runtime: {
        onInstalled: { addListener() {} },
        onMessage: { addListener(listener) { onMessage = listener; } },
        getURL(file) { return `moz-extension://test/${file}`; },
      },
      tabs: { create(options) { created = options; return Promise.resolve(); } },
      storage: { local: { set() {} } },
    },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'background.js'), 'utf8'), context);
  await onMessage({ type: 'open-library' });
  assert.equal(created.url, 'moz-extension://test/src/library.html');
  assert.equal(created.active, true);
});
