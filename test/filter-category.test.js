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
    this.style = { display: '' };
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
    const simple = selector.trim();
    if (simple === '*') return true;
    if (simple === 'a[href*="/book/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    }
    if (simple === 'a[href*="/tags/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/tags/');
    }
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === 'li') return this.tagName === 'LI';
    if (simple === '.g_book_item') return this.className.split(/\s+/).includes('g_book_item');
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple === 'li[class*="g_col"]') return this.tagName === 'LI' && this.className.includes('g_col');
    return false;
  }

  querySelectorAll(selector) {
    const selectors = selector.split(',');
    const matches = [];
    const visit = (element) => {
      if (selectors.some((part) => element.matches(part))) matches.push(element);
      element.children.forEach(visit);
    };
    this.children.forEach(visit);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    const selectors = selector.split(',');
    let element = this;
    while (element) {
      if (selectors.some((part) => element.matches(part))) return element;
      element = element.parentElement;
    }
    return null;
  }

  getBoundingClientRect() {
    return { width: this.width, height: this.height };
  }
}

function loadCategory(pathname, settings) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'category-results' });
  const makeCard = (id, title, chapters, stones, tag) => {
    const card = new Element('li', { className: 'g_col category-book' });
    card.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
    card.appendChild(new Element('h3', { text: title }));
    card.appendChild(new Element('a', { attributes: { href: `/tags/${tag}` }, text: tag }));
    card.appendChild(new Element('span', {
      text: `Rating: 4.${chapters} · Total chapters: ${chapters} · Power stones: ${stones}`,
    }));
    list.appendChild(card);
  };
  makeCard('100001', 'Beta Fantasy', 20, 200, 'magic');
  makeCard('100002', 'Alpha Fantasy', 40, 800, 'magic');
  makeCard('100003', 'Gamma Fantasy', 10, 900, 'romance');
  body.appendChild(list);

  const data = { books: {}, settings: { ...settings } };
  const listeners = [];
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
    location: { pathname },
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'category' }, settings },
    WebnovelExtensionOnRuntime(listener) {
      listeners.push(listener);
      listener(context.WebnovelExtensionRuntime);
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  for (const file of ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context);
  }
  return {
    context,
    list,
    cards: list.children,
    data,
    setRuntime(route, nextSettings) {
      context.WebnovelExtensionRuntime = { route, settings: nextSettings };
      listeners[0](context.WebnovelExtensionRuntime);
    },
  };
}

const baseSettings = {
  enabled: true,
  filtersEnabled: true,
  excludedTags: [],
  includedTags: [],
  minRating: 0,
  minChapters: 0,
  minStones: 0,
  showUnrated: true,
  sortMode: '',
};

for (const pathname of ['/category/fantasy', '/categories/fantasy']) {
  test(`${pathname} uses category context and category-owned cards`, () => {
    const fixture = loadCategory(pathname, {
      ...baseSettings,
      includedTags: ['fantasy'],
      excludedTags: ['romance'],
    });
    const { context, cards } = fixture;

    assert.equal(context.WebnovelExtensionRuntime.route.kind, 'list');
    assert.equal(context.WebnovelExtensionRuntime.route.page, 'category');
    assert.equal(context.WebnovelExtensionPageLayouts.forRoute(context.WebnovelExtensionRuntime.route).page, 'category');
    assert.ok(context.WebnovelExtensionPageLayouts.forRoute({ kind: 'list', page: 'category' }).cardSelectors.includes('li[class*="g_col"]'));
    assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), [
      'Beta Fantasy',
      'Alpha Fantasy',
      'Gamma Fantasy',
    ]);
    assert.equal(cards[0].style.display, '');
    assert.equal(cards[1].style.display, '');
    assert.equal(cards[2].style.display, 'none');
  });
}

test('category thresholds and sort order apply to all discovered cards', () => {
  const { cards } = loadCategory('/category/fantasy', {
    ...baseSettings,
    minChapters: 20,
    minStones: 500,
    sortMode: 'chaptersAsc',
  });

  assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), [
    'Gamma Fantasy',
    'Beta Fantasy',
    'Alpha Fantasy',
  ]);
  assert.equal(cards[0].style.display, 'none');
  assert.equal(cards[1].style.display, 'none');
  assert.equal(cards[2].style.display, '');
});

test('category hidden shells restore when filtering is disabled', () => {
  const fixture = loadCategory('/categories/fantasy', {
    ...baseSettings,
    minChapters: 20,
    sortMode: 'chaptersAsc',
  });

  assert.equal(fixture.cards[0].style.display, 'none');
  fixture.setRuntime(
    { kind: 'list', page: 'category' },
    { ...baseSettings, filtersEnabled: false, sortMode: 'chaptersAsc' }
  );

  assert.deepEqual(fixture.cards.map((card) => card.querySelector('h3').textContent), [
    'Gamma Fantasy',
    'Beta Fantasy',
    'Alpha Fantasy',
  ]);
  assert.deepEqual(fixture.cards.map((card) => card.style.display), ['', '', '']);
  assert.equal(fixture.cards[0].dataset.webnovelTagfilterHidden, undefined);
});
