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
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple === '.g_book_item') return this.className.split(/\s+/).includes('g_book_item');
    if (simple === 'a[href*="/book/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    }
    if (simple === 'a[href*="/tags/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/tags/');
    }
    if (simple === 'a[href*="/tag/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/tag/');
    }
    if (simple.includes('[class*="tag"]')) return this.className.toLowerCase().includes('tag');
    if (simple.includes('[class*="shelf"]')) return this.className.toLowerCase().includes('shelf');
    if (simple.includes('[class*="story-item"]')) return this.className.includes('story-item');
    if (simple.includes('[class*="book-item"]')) return this.className.includes('book-item');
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

function loadTags(pathname, settings) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'tag-grid' });
  const observers = [];
  const listeners = [];
  const data = { books: {}, settings: { ...settings } };

  const makeCard = ({ id, title, tagHref, tagText, rating, chapters, stones, display }) => {
    const card = new Element('li', { className: 'g_col', display });
    card.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
    card.appendChild(new Element('h3', { text: title }));
    if (tagHref) {
      card.appendChild(new Element('a', { attributes: { href: tagHref }, text: tagText || '' }));
    }
    card.appendChild(new Element('span', {
      text: `Rating: ${rating} · ${chapters} chapters · ${stones} stones`,
    }));
    list.appendChild(card);
    return card;
  };

  makeCard({ id: '100001', title: 'Beta', tagHref: '/tags/harem-novel', tagText: 'harem', rating: '4.9', chapters: 50, stones: 90 });
  makeCard({ id: '100002', title: 'Gamma', rating: '4.2', chapters: 30, stones: 70 });
  makeCard({ id: '100003', title: 'Alpha', tagHref: '/tags/fantasy', rating: '4.8', chapters: 20, stones: 50 });
  makeCard({ id: '100004', title: 'Delta', tagHref: '/tag/fantasy', rating: '3.1', chapters: 10, stones: 40 });
  body.appendChild(list);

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
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe() {}
      disconnect() {}
    },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'tags' }, settings },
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
    makeCard,
    emitRuntime(runtime) {
      listeners.forEach((listener) => listener(runtime));
    },
    triggerMutations() {
      observers.forEach((observer) => observer.callback());
    },
  };
}

test('singular tag routes use the tags layout and fallback to the page tag', () => {
  const fixture = loadTags('/tag/fantasy', {
    enabled: true,
    filtersEnabled: true,
    includedTags: ['fantasy'],
    excludedTags: ['harem'],
    minChapters: 20,
    minStones: 50,
    showUnrated: true,
    sortMode: 'chaptersAsc',
  });
  const { cards } = fixture;
  const layout = fixture.context.WebnovelExtensionPageLayouts.forRoute(
    fixture.context.WebnovelExtensionRuntime.route
  );

  assert.equal(fixture.context.WebnovelExtensionRuntime.route.page, 'tags');
  assert.equal(layout.page, 'tags');
  assert.ok(layout.cardSelectors.includes('.g_col'));
  assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), ['Delta', 'Alpha', 'Gamma', 'Beta']);
  assert.equal(cards[0].style.display, 'none');
  assert.equal(cards[1].style.display, '');
  assert.equal(cards[2].style.display, '');
  assert.equal(cards[3].style.display, 'none');
});

test('plural tag routes read singular and plural tag links, thresholds, and sorting', () => {
  const fixture = loadTags('/tags/fantasy', {
    enabled: true,
    filtersEnabled: true,
    includedTags: ['fantasy'],
    excludedTags: ['harem'],
    minChapters: 15,
    minStones: 45,
    showUnrated: true,
    sortMode: 'title',
  });
  const { cards } = fixture;

  assert.deepEqual(cards.map((card) => card.querySelector('h3').textContent), ['Alpha', 'Beta', 'Delta', 'Gamma']);
  assert.equal(cards[0].style.display, '');
  assert.equal(cards[1].style.display, 'none');
  assert.equal(cards[2].style.display, 'none');
  assert.equal(cards[3].style.display, '');
});

test('dynamic tag cards are filtered and hidden shells restore when filtering stops', () => {
  const fixture = loadTags('/tags/fantasy', {
    enabled: true,
    filtersEnabled: true,
    includedTags: ['fantasy'],
    excludedTags: ['harem'],
    minChapters: 20,
    minStones: 50,
    showUnrated: true,
    sortMode: '',
  });
  const initialHidden = fixture.cards[0];
  fixture.triggerMutations();
  assert.equal(initialHidden.style.display, 'none');

  const newcomer = fixture.makeCard({
    id: '100005',
    title: 'Echo',
    tagHref: '/tag/fantasy',
    rating: '4.5',
    chapters: 25,
    stones: 55,
  });
  fixture.triggerMutations();
  assert.equal(newcomer.style.display, '');

  fixture.emitRuntime({
    route: { kind: 'list', page: 'tags' },
    settings: { enabled: true, filtersEnabled: false, sortMode: '' },
  });
  assert.equal(initialHidden.style.display, '');
  assert.equal(fixture.cards[3].style.display, '');
});
