const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function loadStorage(initial = {}, legacyBooks = null) {
  const data = { ...initial };
  const context = {
    localStorage: {
      getItem(key) {
        return key === 'tfBooks' && legacyBooks ? JSON.stringify(legacyBooks) : null;
      },
    },
    browser: {
      storage: {
        local: {
          async get(key) {
            return { [key]: data[key] };
          },
          async set(values) {
            Object.assign(data, values);
          },
        },
      },
    },
  };
  context.globalThis = context;
  for (const file of ['book-state.js', 'storage-adapter.js']) {
    vm.runInNewContext(
      fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'),
      context
    );
  }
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
test('migrates the legacy localStorage book map once', async () => {
  const { api, data } = loadStorage({}, { Legacy_222222222: { mark: 'block', title: 'Legacy' } });
  const books = await api.getBooks();
  assert.equal(books['222222222'].mark, 'block');
  assert.equal(books['222222222'].title, 'Legacy');
  assert.ok(data.books['222222222']);
});
