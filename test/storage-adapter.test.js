const assert = require('node:assert/strict');
const test = require('node:test');
const { gmStorage, loadSources } = require('./helpers/dom-fixture');

function loadStorage(data = {}, overrides) {
  const context = { ...gmStorage(data), ...overrides };
  loadSources(context, ['book-state.js', 'storage-adapter.js']);
  return { api: context.WebnovelExtensionStorage, state: context.WebnovelBookState, data };
}

test('loads and rewrites books through the canonical storage shape', async () => {
  const { api, data } = loadStorage({ books: { Novel_123456789: 'like' } });
  const books = await api.getBooks();
  assert.equal(books['123456789'].mark, 'like');
  assert.ok(data.books['123456789']);
  assert.equal(data.books.Novel_123456789, undefined);
});

test('updates a canonical book without creating an empty orphan', async () => {
  const { api, state } = loadStorage();

  const saved = await api.updateBook('Novel_123456789', (book) => state.applyMark(book, 'block', 1000));
  assert.equal(saved.mark, 'block');
  assert.equal((await api.getBooks())['123456789'].boardCol, 'done');
  const removed = await api.updateBook('Novel_123456789', (book) => state.applyMark(book, 'block', 1100));
  assert.equal(removed, null);
  assert.equal((await api.getBooks())['123456789'], undefined);
});

test('overlapping settings updates preserve each change and return saved preferences', async () => {
  const { api, data } = loadStorage({ settings: { minRating: 4 } });
  const [first, second] = await Promise.all([
    api.updateSettings({ readerWidth: 1100 }),
    api.updateSettings({ enabled: false }),
  ]);
  assert.equal(first.readerWidth, 1100);
  assert.equal(second.enabled, false);
  assert.equal(second.showUnrated, true);
  assert.equal(data.settings.readerWidth, 1100);
  assert.equal(data.settings.minRating, 4);
});

test('settings updates return false after a storage write fails', async () => {
  const { api } = loadStorage({}, { GM_setValue() { throw new Error('quota exceeded'); } });
  assert.equal(await api.updateSettings({ enabled: false }), false);
  assert.equal((await api.getSettings()).enabled, true);
});

test('requests use the page fetch with credentials and expose the response body', async () => {
  const unsafeWindow = {
    fetch(url, init) {
      assert.equal(this, unsafeWindow);
      assert.equal(url, 'https://www.webnovel.com/book/123/catalog');
      assert.equal(init.credentials, 'include');
      assert.equal(init.method, 'GET');
      assert.equal(init.headers.Accept, 'text/html');
      assert.equal(init.signal, undefined);
      return new Response('Catalog', { status: 200 });
    },
  };
  const { api } = loadStorage({}, { unsafeWindow, location: { href: 'https://www.webnovel.com/book/123' }, fetch: () => assert.fail('sandbox fetch') });
  const response = await api.request('/book/123/catalog', { accept: 'text/html' });
  assert.equal(response.ok, true);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'Catalog');
});

test('requests fall back to sandbox fetch without an unsafe window', async () => {
  const { api } = loadStorage({}, {
    fetch: (_url, init) => {
      assert.equal(init.credentials, 'include');
      return Response.json({ ok: true });
    },
  });
  assert.deepEqual(await (await api.request('/library')).json(), { ok: true });
});
