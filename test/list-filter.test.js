const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, loadSources } = require('./helpers/dom-fixture');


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
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']);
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
