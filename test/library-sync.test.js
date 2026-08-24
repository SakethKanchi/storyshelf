const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Node {
  constructor(tagName, { attributes = {}, text = '' } = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attributes };
    this.textContent = text;
    this.children = [];
    this.parentElement = null;
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  closest(selector) {
    if (selector.includes('li') && this.tagName === 'LI') return this;
    return this.parentElement && selector.includes(this.parentElement.tagName.toLowerCase())
      ? this.parentElement
      : null;
  }

  querySelectorAll(selector) {
    const result = [];
    const visit = (node) => {
      node.children.forEach((child) => {
        if (selector === 'a[href*="/book/"]' && child.tagName === 'A' && (child.getAttribute('href') || '').includes('/book/')) result.push(child);
        visit(child);
      });
    };
    visit(this);
    return result;
  }
}

function loadSync(root, books = {}) {
  const updates = {};
  let setBooksCalls = 0;
  const context = {
    document: root,
    WebnovelBookState: {
      canonicalBookId(value) { return String(value).replace(/^.*_/, ''); },
    },
    WebnovelExtensionStorage: {
      async getBooks() { return books; },
      async setBooks(nextBooks) { setBooksCalls += 1; Object.assign(books, nextBooks); },
      async updateBook(id, update) { updates[id] = update(books[id]); books[id] = updates[id]; },
    },
    fetch: async () => ({ ok: true, async text() { return '<library />'; } }),
    DOMParser: class { parseFromString() { return root; } },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'library-sync.js'), 'utf8'),
    context
  );
  return { api: context.WebnovelExtensionLibrarySync, updates, get setBooksCalls() { return setBooksCalls; } };
}

test('extracts logged-in read position without mistaking total chapters', () => {
  const root = new Node('document');
  const card = root.appendChild(new Node('li', { text: '1,224 Chapters · Continue reading Chapter 37' }));
  card.appendChild(new Node('a', { attributes: { href: '/book/Novel_123456' } }));
  const { api } = loadSync(root);
  const progress = api.parseLibraryProgress(root);
  assert.equal(progress['123456'], 37);
});
test('ignores book links without a card shell', () => {
  const root = new Node('document');
  root.appendChild(new Node('a', { attributes: { href: '/book/Detached_999' } }));
  const { api } = loadSync(root);
  assert.deepEqual(Object.keys(api.parseLibraryProgress(root)), []);
});

test('syncs native library progress into saved books', async () => {
  const root = new Node('document');
  const first = root.appendChild(new Node('li', { text: 'Read to Chapter 18' }));
  first.appendChild(new Node('a', { attributes: { href: '/book/Novel_123456' } }));
  const second = root.appendChild(new Node('li', { text: 'Continue reading Chapter 6' }));
  second.appendChild(new Node('a', { attributes: { href: '/book/Other_654321' } }));
  const books = {
    '123456': { title: 'Novel', chapter: null },
    '654321': { title: 'Other', chapter: null },
  };
  const loaded = loadSync(root, books);
  assert.equal(await loaded.api.sync(), 2);
  assert.equal(loaded.setBooksCalls, 1);
  assert.equal(books['123456'].chapter, 18);
  assert.equal(books['654321'].chapter, 6);
});
