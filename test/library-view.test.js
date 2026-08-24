const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Node {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.className = '';
    this.id = '';
    this.textContent = '';
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.classList = {
      add: (...names) => names.forEach((name) => this._toggleClass(name, true)),
      toggle: (name, force) => this._toggleClass(name, force),
      contains: (name) => this.className.split(/\s+/).includes(name),
    };
  }

  _toggleClass(name, force) {
    const names = new Set(this.className.split(/\s+/).filter(Boolean));
    if (force) names.add(name);
    else names.delete(name);
    this.className = [...names].join(' ');
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  prepend(child) {
    child.parentElement = this;
    this.children.unshift(child);
    return child;
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
    this.parentElement = null;
  }

  replaceChildren(...children) {
    this.children = [];
    children.forEach((child) => this.appendChild(child));
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  matches(selector) {
    const simple = selector.trim();
    if (simple === 'img') return this.tagName === 'IMG';
    if (simple.startsWith('.')) return this.classList.contains(simple.slice(1));
    const role = simple.match(/^\[role=["']?([^"']+)["']?\]$/);
    if (role) return this.getAttribute('role') === role[1];
    return false;
  }

  querySelectorAll(selector) {
    const selectors = selector.split(',').map((part) => part.trim()).filter(Boolean);
    const result = [];
    const visit = (node) => {
      node.children.forEach((child) => {
        if (selectors.some((part) => child.matches(part))) result.push(child);
        visit(child);
      });
    };
    visit(this);
    return result;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

async function loadLibrary(books, metadata = null, coverFetch = null) {
  const html = new Node('html');
  const body = new Node('body');
  html.appendChild(body);
  const currentBooks = { ...books };
  const fetched = [];
  const document = {
    body,
    documentElement: html,
    createElement(tagName) { return new Node(tagName); },
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
  const context = {
    fetch: coverFetch || undefined,
    document,
    WebnovelBookState: {
      cleanBookTitle(value) { return String(value || '').trim(); },
      applyMark(book) { return book; },
    },
    WebnovelExtensionStorage: {
      async getBooks() { return currentBooks; },
      async updateBook(id, update) { currentBooks[id] = update(currentBooks[id]); },
    },
    ...(metadata ? {
      WebnovelExtensionFollowRefresh: {
        async fetchBookMeta(id) {
          fetched.push(id);
          return metadata[id] || null;
        },
      },
    } : {}),
    WebnovelExtensionOnRuntime(listener) {
      listener({ route: { kind: 'library' } });
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'library-view.js'), 'utf8'),
    context
  );
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  return { cards: body.querySelectorAll('.webnovel-extension-library-card'), books: currentBooks, fetched };
}

test('keeps cover image when cross-origin cover fetch fails', async () => {
  const result = await loadLibrary(
    { book: { title: 'Book', cover: 'https://book-pic.webnovel.com/bookcover/book' } },
    null,
    async () => { throw new Error('cross-origin failure'); }
  );
  const image = result.cards[0].querySelector('img');
  assert.ok(image);
  assert.equal(image.src, 'https://book-pic.webnovel.com/bookcover/book');
});
test('falls back to CDN cover variants after a failed stored URL', async () => {
  const result = await loadLibrary({
    '123456': { title: 'Book', cover: 'https://invalid.example/cover.jpg' },
  });
  const image = result.cards[0].querySelector('img');
  assert.equal(image.src, 'https://invalid.example/cover.jpg');
  image.onerror();
  assert.equal(image.src, 'https://book-pic.webnovel.com/bookcover/123456?imageMogr2/thumbnail/300');
});


test('does not invent a halfway fill when total chapters are unknown', async () => {
  const { cards } = await loadLibrary({
    known: { title: 'Known total', chapter: 12, totalChapters: 40 },
    unknown: { title: 'Unknown total', chapter: 7, totalChapters: null },
    notStarted: { title: 'Not started', chapter: null, totalChapters: 40 },
  });
  const known = cards.find((card) => card.dataset.id === 'known');
  const unknown = cards.find((card) => card.dataset.id === 'unknown');
  const notStarted = cards.find((card) => card.dataset.id === 'notStarted');
  const knownMeter = known.querySelector('[role="progressbar"]');
  const unknownMeter = unknown.querySelector('[role="progressbar"]');
  const notStartedMeter = notStarted.querySelector('[role="progressbar"]');
  assert.equal(known.querySelector('.webnovel-extension-library-progress-fill').style.width, '30%');
  assert.equal(knownMeter.getAttribute('aria-valuenow'), '12');
  assert.equal(unknown.querySelector('.webnovel-extension-library-progress-fill').style.width, '0%');
  assert.equal(unknownMeter.getAttribute('aria-valuenow'), null);
  assert.equal(unknownMeter.getAttribute('aria-valuetext'), 'Chapter 7; total chapters unknown');
  assert.equal(notStarted.querySelector('.webnovel-extension-library-progress').textContent, 'Chapter 0 / 40');
  assert.equal(notStarted.querySelector('.webnovel-extension-library-progress-fill').style.width, '0%');
  assert.equal(notStartedMeter.getAttribute('aria-valuenow'), '0');
});

test('refreshes totals for every saved book', async () => {
  const result = await loadLibrary(
    {
      first: { title: 'First', chapter: 4, totalChapters: 20 },
      second: { title: 'Second', chapter: null, totalChapters: null },
    },
    {
      first: { totalChapters: 24 },
      second: { totalChapters: 80 },
    }
  );
  assert.deepEqual([...result.fetched].sort(), ['first', 'second']);
  assert.equal(result.books.first.totalChapters, 24);
  assert.equal(result.books.second.totalChapters, 80);
  const second = result.cards.find((card) => card.dataset.id === 'second');
  assert.equal(second.querySelector('.webnovel-extension-library-progress').textContent, 'Chapter 0 / 80');
  assert.equal(second.querySelector('.webnovel-extension-library-progress-fill').style.width, '0%');
});
