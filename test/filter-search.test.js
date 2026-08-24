const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, loadSources } = require('./helpers/dom-fixture');


function loadSearch(settings) {
  const body = new Element('body');
  const list = new Element('section', { className: 'search-results' });
  const cards = [];
  let runtimeListener = null;
  const add = (title, chapters, rating, tags) => {
    const shell = new Element('li', { className: 'search-shell', display: 'grid' });
    const card = new Element('div', { className: 'g_col search-book' });
    card.appendChild(new Element('a', { attributes: { href: `/book/${title}_31000${cards.length + 1}` } }));
    card.appendChild(new Element('h3', { text: title }));
    tags.forEach((tag) => card.appendChild(new Element('a', { attributes: { href: `/tags/${tag}` }, text: tag })));
    card.appendChild(new Element('span', { text: ` Rating: ${rating} · Total Chapters: ${chapters} · Power Stones: ${chapters * 10}` }));
    shell.appendChild(card); list.appendChild(shell); cards.push({ shell, card });
  };
  add('Gamma', 90, '3.8', ['fantasy']);
  add('Alpha', 240, '4.7', ['fantasy', 'magic']);
  add('Beta', 40, '4.9', ['harem']);
  body.appendChild(list);
  const data = { books: {}, settings: { ...settings } };
  const document = { body, documentElement: new Element('html'), querySelectorAll: (selector) => body.querySelectorAll(selector), createElement: (tag) => new Element(tag), addEventListener() {}, dispatchEvent() {} };
  const context = { document, location: { pathname: '/search?keyword=fantasy' }, setTimeout, requestIdleCallback: (callback) => callback(), MutationObserver: class { observe() {} disconnect() {} }, CustomEvent: class {}, browser: { storage: { local: { async get(key) { return { [key]: data[key] }; }, async set(values) { Object.assign(data, values); } } } }, WebnovelExtensionRuntime: { route: { kind: 'list', page: 'search' }, settings }, WebnovelExtensionOnRuntime(listener) { runtimeListener = listener; listener(context.WebnovelExtensionRuntime); }, globalThis: null };
  context.globalThis = context;
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']);
  return { cards, list, context, runtimeListener };
}

test('search route discovers g_col cards and applies thresholds and tags', () => {
  const { cards, context } = loadSearch({ enabled: true, filtersEnabled: true, minRating: 4, minChapters: 100, excludedTags: ['harem'], includedTags: ['fantasy'], showUnrated: false, sortMode: '' });
  assert.equal(context.WebnovelExtensionRuntime.route.page, 'search');
  assert.ok(context.WebnovelExtensionPageLayouts.forRoute({ kind: 'list', page: 'search' }).cardSelectors.includes('.g_col'));
  assert.equal(cards[0].shell.style.display, 'none');
  assert.equal(cards[1].shell.style.display, 'grid');
  assert.equal(cards[2].shell.style.display, 'none');
});

test('search route sorts result shells and restores hidden cards', () => {
  const { cards, list, runtimeListener } = loadSearch({ enabled: true, filtersEnabled: true, showUnrated: true, sortMode: 'title' });
  assert.deepEqual(list.children.map((shell) => shell.querySelector('h3').textContent), ['Alpha', 'Beta', 'Gamma']);
  runtimeListener({ route: { kind: 'list', page: 'search' }, settings: { enabled: true, filtersEnabled: false, sortMode: '' } });
  cards.forEach(({ shell }) => assert.equal(shell.style.display, 'grid'));
});
