const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Element {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.className = options.className || '';
    this.attributes = { ...(options.attributes || {}) };
    this.style = { display: options.display || '' };
    this.dataset = {};
    this.parentElement = null;
    this.children = [];
    this.ownText = options.text || '';
    this.width = options.width || 260;
    this.height = options.height || 180;
  }

  appendChild(child) {
    if (child.parentElement) {
      child.parentElement.children = child.parentElement.children.filter((item) => item !== child);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  get textContent() {
    return this.ownText + this.children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this.ownText = String(value);
    this.children = [];
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  matches(selector) {
    const alternatives = selector.split(',').map((part) => part.trim()).filter(Boolean);
    if (alternatives.length > 1) return alternatives.some((part) => this.matches(part));
    const simple = alternatives[0] || '';
    if (simple === '*') return true;
    if (simple === 'a[href*="/book/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    }
    if (simple === 'a[href*="/tags/"]' || simple === 'a[href*="/tag/"]') {
      return this.tagName === 'A' && /\/tags?\//.test(this.getAttribute('href') || '');
    }
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === 'li') return this.tagName === 'LI';
    if (simple === '.g_col' || simple === '.g_book_item') {
      return this.className.split(/\s+/).includes(simple.slice(1));
    }
    if (simple === '[data-report-dt="cbid"]') return this.getAttribute('data-report-dt') === 'cbid';
    if (simple.includes('[class*="title"]')) return this.className.toLowerCase().includes('title');
    if (simple.includes('[class*="story-item"]')) return this.className.includes('story-item');
    if (simple.includes('[class*="book-item"]')) return this.className.includes('book-item');
    if (simple.includes('[class*="shelf"]')) return this.className.includes('shelf');
    return false;
  }

  querySelectorAll(selector) {
    const matches = [];
    const visit = (element) => {
      if (element.matches(selector)) matches.push(element);
      element.children.forEach(visit);
    };
    this.children.forEach(visit);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    let element = this;
    while (element) {
      if (element.matches(selector)) return element;
      element = element.parentElement;
    }
    return null;
  }

  getBoundingClientRect() {
    return { width: this.width, height: this.height };
  }
}

function loadLibraryList(settings) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'library-list' });
  const cards = [];
  const makeCard = ({ id, title, tag, chapters, stones }) => {
    const card = new Element('li', { className: 'g_col' });
    card.appendChild(new Element('a', { attributes: { href: `/book/${id}` } }));
    card.appendChild(new Element('h2', { text: title }));
    card.appendChild(new Element('a', {
      attributes: { href: `/tags/${tag}` },
      text: tag === 'harem' ? '' : tag,
    }));
    card.appendChild(new Element('span', { text: `Rating: 4.0 · ${chapters} chapters · ${stones} stones` }));
    list.appendChild(card);
    cards.push(card);
  };

  makeCard({ id: '100001', title: 'Beta', tag: 'harem', chapters: 10, stones: 80 });
  makeCard({ id: '100002', title: 'Alpha', tag: 'magic', chapters: 20, stones: 240 });
  makeCard({ id: '100003', title: 'Gamma', tag: 'magic', chapters: 30, stones: 120 });
  body.appendChild(list);

  const data = { books: {}, settings: { ...settings } };
  const runtimeListeners = [];
  const document = {
    body,
    documentElement: new Element('html'),
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
    createElement(tagName) { return new Element(tagName); },
    addEventListener() {},
    dispatchEvent() {},
  };
  const context = {
    document,
    location: { pathname: '/library-list' },
    localStorage: { getItem() { return null; } },
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'library-list' }, settings },
    WebnovelExtensionOnRuntime(listener) {
      runtimeListeners.push(listener);
      listener(context.WebnovelExtensionRuntime);
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;

  for (const file of ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context, { filename: file });
  }
  return { context, list, cards, runtimeListeners };
}

function visibleTitles(cards) {
  return cards
    .filter((card) => card.style.display !== 'none')
    .map((card) => card.querySelector('h2').textContent);
}

test('discovers native library-list cards and owns the exact route page', () => {
  const fixture = loadLibraryList({ enabled: true, filtersEnabled: true, showUnrated: true, sortMode: '' });
  assert.equal(fixture.context.WebnovelExtensionRuntime.route.page, 'library-list');
  const layout = fixture.context.WebnovelExtensionPageLayouts.forRoute(fixture.context.WebnovelExtensionRuntime.route);
  assert.ok(layout, 'library-list must have a list-filter layout adapter');
  assert.equal(layout.page, 'library-list');
  assert.equal(fixture.list.children.length, 3);
  assert.equal(visibleTitles(fixture.cards).length, 3);
});

test('filters native cards by title-bearing metadata, excluded tag, and chapter threshold', () => {
  const fixture = loadLibraryList({
    enabled: true,
    filtersEnabled: true,
    excludedTags: ['harem'],
    includedTags: [],
    minChapters: 15,
    showUnrated: true,
    sortMode: '',
  });
  assert.deepEqual(visibleTitles(fixture.cards), ['Alpha', 'Gamma']);
  assert.equal(fixture.cards[0].style.display, 'none');
  assert.equal(fixture.cards[1].style.display, '');
  assert.equal(fixture.cards[2].style.display, '');
});

test('sorts discovered library-list cards by their native titles', () => {
  const fixture = loadLibraryList({ enabled: true, filtersEnabled: true, showUnrated: true, sortMode: 'title' });
  assert.deepEqual(fixture.list.children.map((card) => card.querySelector('h2').textContent), [
    'Alpha',
    'Beta',
    'Gamma',
  ]);
});

test('restores hidden native shells when the route filter is disabled', () => {
  const fixture = loadLibraryList({
    enabled: true,
    filtersEnabled: true,
    excludedTags: ['harem'],
    includedTags: [],
    showUnrated: true,
    sortMode: '',
  });
  assert.equal(fixture.cards[0].style.display, 'none');
  assert.equal(fixture.cards[1].style.display, '');
  fixture.runtimeListeners[0]({
    route: { kind: 'list', page: 'library-list' },
    settings: { enabled: true, filtersEnabled: false, showUnrated: true, sortMode: '' },
  });
  assert.deepEqual(visibleTitles(fixture.cards), ['Beta', 'Alpha', 'Gamma']);
  assert.equal(fixture.cards[0].dataset.webnovelTagfilterHidden, undefined);
});
