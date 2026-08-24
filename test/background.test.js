const assert = require('node:assert/strict');
const test = require('node:test');
const { loadSource } = require('./helpers/dom-fixture');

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
  loadSource(context, 'background.js');
  await onMessage({ type: 'open-library' });
  assert.equal(created.url, 'moz-extension://test/src/library.html');
  assert.equal(created.active, true);
});
