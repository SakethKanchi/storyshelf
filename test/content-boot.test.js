const assert = require('node:assert/strict');
const test = require('node:test');
const { loadSources } = require('./helpers/dom-fixture');

function loadContentShell(url) {
  const listeners = new Map();
  const context = {
    URL,
    location: { href: url },
    document: { documentElement: { dataset: {} } },
    queueMicrotask,
    history: {
      pushState(_state, _title, nextUrl) {
        context.location.href = new URL(nextUrl, context.location.href).href;
      },
      replaceState(_state, _title, nextUrl) {
        context.location.href = new URL(nextUrl, context.location.href).href;
      },
    },
    addEventListener(name, callback) {
      listeners.set(name, callback);
    },
    requestIdleCallback(callback) {
      callback();
    },
    browser: {
      storage: {
        local: {
          async get() {
            return { settings: { enabled: true } };
          },
        },
      },
    },
  };
  context.setTimeout = setTimeout;
  context.globalThis = context;
  const files = ['route-gate.js', 'storage-adapter.js', 'content-script.js'];
  loadSources(context, files);
  return { context, listeners };
}

test('boots without querying or mutating the page beyond one marker', async () => {
  const { context } = loadContentShell('https://www.webnovel.com/stories/novel-fantasy');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(context.document.documentElement.dataset.webnovelTagfilter, 'list');
  assert.deepEqual(Object.keys(context.document.documentElement.dataset), ['webnovelTagfilter']);
});

test('updates route state through SPA history without a DOM observer', async () => {
  const { context } = loadContentShell('https://www.webnovel.com/stories/novel-fantasy');
  await new Promise((resolve) => setImmediate(resolve));
  context.history.pushState({}, '', '/library');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(context.document.documentElement.dataset.webnovelTagfilter, 'library');
});
