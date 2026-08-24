const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, loadSources } = require('./helpers/dom-fixture');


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

  loadSources(context, ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']);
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
