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
    const simple = selector.trim();
    if (simple === '*') return true;
    if (simple === 'li') return this.tagName === 'LI';
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === '.g_book_item') return this.className.split(/\s+/).includes('g_book_item');
    if (simple === 'a[href*="/book/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    }
    if (simple === 'a[href*="/tags/"]' || simple === 'a[href*="/tag/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes(simple.includes('/tags/') ? '/tags/' : '/tag/');
    }
    if (simple.includes('[class*="genre"]') && simple.includes('[class*="book"]')) {
      return this.className.includes('genre') && this.className.includes('book');
    }
    if (simple.includes('[class*="g_col"]')) return this.className.includes('g_col');
    if (simple.includes('[class*="shelf"]')) return this.className.includes('shelf');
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
    const selectors = selector.split(',').map((part) => part.trim());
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

function loadGenre(pathname, settings) {
  const body = new Element('body');
  const list = new Element('section', { className: 'genre-list' });
  const makeCard = (id, title, chapters, display = '') => {
    const card = new Element('article', { className: 'g_book_item', display });
    card.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
    card.appendChild(new Element('h3', { text: title }));
    // Deliberately omit tag links/chips: filtering must use /genre(s)/fantasy.
    card.appendChild(new Element('span', { text: `Rating: 4.0 · ${chapters} chapters · ${chapters * 10} stones` }));
    list.appendChild(card);
  };
  makeCard('100001', 'Alpha', 25, 'grid');
  makeCard('100002', 'Beta', 10, 'inline-flex');
  makeCard('100003', 'Gamma', 30);
  body.appendChild(list);

  const data = { books: {}, settings: { ...settings } };
  const listeners = [];
  const document = {
    body,
    documentElement: new Element('html'),
    querySelectorAll(selector) {
      return body.querySelectorAll(selector);
    },
    createElement(tagName) {
      return new Element(tagName);
    },
    addEventListener() {},
    dispatchEvent() {},
  };
  const context = {
    document,
    location: { pathname },
    setTimeout,
    requestIdleCallback(callback) {
      callback();
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    CustomEvent: class {
      constructor(type) {
        this.type = type;
      }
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
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'genre' }, settings },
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
  return { context, list, cards: list.children, listeners };
}

const genrePaths = ['/genre/fantasy', '/genres/fantasy'];

test('uses the exact genre route layout and page tag when cards have no tag chips', () => {
  for (const pathname of genrePaths) {
    const { context, cards } = loadGenre(pathname, {
      enabled: true,
      filtersEnabled: true,
      includedTags: ['fantasy'],
      excludedTags: [],
      showUnrated: true,
      sortMode: '',
    });

    assert.equal(context.WebnovelExtensionRuntime.route.page, 'genre', pathname);
    assert.deepEqual(cards.map((card) => card.style.display), ['grid', 'inline-flex', ''], pathname);
  }
});

test('applies genre thresholds and sorting, then restores hidden shells when disabled', () => {
  for (const pathname of genrePaths) {
    const fixture = loadGenre(pathname, {
      enabled: true,
      filtersEnabled: true,
      includedTags: ['fantasy'],
      excludedTags: [],
      minChapters: 20,
      showUnrated: true,
      sortMode: 'chapters',
    });
    const { context, cards, listeners } = fixture;

    assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), ['Gamma', 'Alpha', 'Beta'], pathname);
    assert.equal(cards[0].style.display, '');
    assert.equal(cards[1].style.display, 'grid');
    assert.equal(cards[2].style.display, 'none');
    assert.equal(cards[2].dataset.webnovelTagfilterHidden, 'true');

    listeners[0]({
      route: context.WebnovelExtensionRuntime.route,
      settings: {
        enabled: true,
        filtersEnabled: false,
        includedTags: ['fantasy'],
        excludedTags: [],
        minChapters: 20,
        showUnrated: true,
        sortMode: 'chapters',
      },
    });

    assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), ['Gamma', 'Alpha', 'Beta'], pathname);
    assert.equal(cards[2].style.display, 'inline-flex');
    assert.equal(cards[2].dataset.webnovelTagfilterHidden, undefined);
    assert.equal(cards[1].style.display, 'grid');
  }
});
