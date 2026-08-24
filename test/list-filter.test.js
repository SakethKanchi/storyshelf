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
    if (simple === 'a[href*="/book/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    if (simple === 'a[href*="/tags/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/tags/');
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === 'li') return this.tagName === 'LI';
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple.includes('[class*="title"]')) return this.className.toLowerCase().includes('title');
    if (simple.includes('[class*="story-item"]')) return this.className.includes('story-item');
    if (simple.includes('[class*="book-item"]')) return this.className.includes('book-item');
    if (simple === '.g_book_item') return this.className.split(/\s+/).includes('g_book_item');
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
    let element = this;
    while (element) {
      if (selector === 'li' && element.tagName === 'LI') return element;
      if (selector.includes('.book-card') && element.className.includes('book-card')) return element;
      if (selector.includes('.g_col') && element.className.split(/\s+/).includes('g_col')) return element;
      if (selector.includes('[class*="story-item"]') && element.className.includes('story-item')) return element;
      if (selector.includes('[class*="book-item"]') && element.className.includes('book-item')) return element;
      element = element.parentElement;
    }
    return null;
  }
  getBoundingClientRect() {
    return { width: this.width, height: this.height };
  }
}

function loadList(settings) {
  const body = new Element('body');
  const list = new Element('section', { className: 'story-list' });
  const makeCard = (id, title, chapters) => {
    const card = new Element('article', { className: 'book-card' });
    card.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
    card.appendChild(new Element('h3', { text: title }));
    card.appendChild(new Element('a', {
      attributes: { href: title === 'Beta' ? '/tags/harem-novel' : '/tags/magic' },
      text: title === 'Beta' ? '' : 'magic',
    }));
    card.appendChild(new Element('span', { text: `Rating: 4.0 · ${chapters} chapters · ${chapters * 10} stones` }));
    list.appendChild(card);
  };
  makeCard('100001', 'Beta', 10);
  makeCard('100002', 'Alpha', 20);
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
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'stories' }, settings },
    WebnovelExtensionOnRuntime(listener) { listeners.push(listener); listener(context.WebnovelExtensionRuntime); return () => {}; },
    globalThis: null,
  };
  context.globalThis = context;
  for (const file of ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context);
  }
  return { context, list, cards: list.children, data };
}

test('sorts all popup sort modes through the list pipeline', () => {
  for (const [mode, expected] of [
    ['title', ['Alpha', 'Beta']],
    ['chapters', ['Alpha', 'Beta']],
    ['chaptersAsc', ['Beta', 'Alpha']],
    ['stones', ['Alpha', 'Beta']],
  ]) {
    const { cards } = loadList({ enabled: true, filtersEnabled: true, sortMode: mode });
    assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), expected, mode);
  }
});

test('does not treat a chapter label as a total chapter count', () => {
  const { cards } = loadList({
    enabled: true,
    filtersEnabled: true,
    minChapters: 15,
    showUnrated: true,
    sortMode: '',
  });
  assert.equal(cards[0].style.display, 'none');
  assert.equal(cards[1].style.display, '');
});

test('matches tag slugs when tag links have no visible text', () => {
  const { cards } = loadList({
    enabled: true,
    filtersEnabled: true,
    excludedTags: ['harem'],
    includedTags: [],
    showUnrated: true,
    sortMode: '',
  });
  assert.equal(cards[0].style.display, 'none');
  assert.equal(cards[1].style.display, '');
});
