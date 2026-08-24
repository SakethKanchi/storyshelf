const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, loadSources } = require('./helpers/dom-fixture');


function loadRanking(settings) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'ranking-list' });
  const runtimeListeners = [];
  const makeCard = ({ id, title, rating, chapters, stones, tags }) => {
    const shell = new Element('li', { className: 'ranking-row', display: 'grid' });
    const card = new Element('div', { className: 'g_col ranking-book' });
    const bookHref = `/book/${title}_${id}`;
    card.appendChild(new Element('a', { attributes: { href: bookHref } }));
    card.appendChild(new Element('a', { attributes: { href: bookHref }, text: `${title} cover` }));
    card.appendChild(new Element('h3', { text: title }));
    const tagContainer = new Element('div', { className: 'g_tags' });
    tags.forEach((tag) => tagContainer.appendChild(new Element('a', {
      attributes: { href: `/tags/${tag}` },
      text: tag,
    })));
    card.appendChild(tagContainer);
    card.appendChild(new Element('span', { className: 'ranking-rating', text: ` Rating: ${rating}` }));
    card.appendChild(new Element('span', { className: 'ranking-chapters', text: ` Total Chapters: ${chapters}` }));
    card.appendChild(new Element('span', { className: 'ranking-stones', text: ` Power Stones: ${stones.toLocaleString('en-US')}` }));
    shell.appendChild(card);
    list.appendChild(shell);
    return { shell, card };
  };

  const fixtures = [
    makeCard({ id: '210001', title: 'Gamma', rating: '4.2', chapters: 145, stones: 800, tags: ['fantasy', 'magic'] }),
    makeCard({ id: '210002', title: 'Alpha', rating: '4.8', chapters: 310, stones: 2500, tags: ['magic'] }),
    makeCard({ id: '210003', title: 'Beta', rating: '3.1', chapters: 95, stones: 400, tags: ['harem'] }),
  ];
  body.appendChild(list);

  const data = { books: {}, settings: { ...settings } };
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
    location: { pathname: '/ranking' },
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'ranking' }, settings },
    WebnovelExtensionOnRuntime(listener) {
      runtimeListeners.push(listener);
      listener(context.WebnovelExtensionRuntime);
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']);
  assert.equal(context.WebnovelExtensionRuntime.route.page, 'ranking');
  return { context, list, fixtures, runtimeListeners, data };
}

test('discovers native ranking .g_col cards and applies explicit metric thresholds', () => {
  const { fixtures, context } = loadRanking({
    enabled: true,
    filtersEnabled: true,
    minRating: 4,
    minChapters: 100,
    minStones: 700,
    showUnrated: false,
    sortMode: '',
  });

  assert.equal(fixtures[0].card.className, 'g_col ranking-book');
  assert.ok(context.WebnovelExtensionPageLayouts.forRoute({ kind: 'list', page: 'ranking' }).cardSelectors.includes('section.g_hr'));
  assert.equal(fixtures[0].card.querySelectorAll('a[href*="/book/"]').length, 2);
  assert.equal(fixtures[0].shell.style.display, 'grid');
  assert.equal(fixtures[1].shell.style.display, 'grid');
  assert.equal(fixtures[2].shell.style.display, 'none');
});

test('filters ranking cards by native tag links and restores hidden shells', () => {
  const { fixtures, runtimeListeners } = loadRanking({
    enabled: true,
    filtersEnabled: true,
    excludedTags: ['harem'],
    includedTags: ['magic'],
    showUnrated: true,
    sortMode: '',
  });

  assert.equal(fixtures[0].shell.style.display, 'grid');
  assert.equal(fixtures[1].shell.style.display, 'grid');
  assert.equal(fixtures[2].shell.style.display, 'none');

  runtimeListeners[0]({
    route: { kind: 'list', page: 'ranking' },
    settings: { enabled: true, filtersEnabled: false, sortMode: '' },
  });
  assert.equal(fixtures[2].shell.style.display, 'grid');
});

test('sorts discovered ranking shells by title while preserving ranking route ownership', () => {
  const { list, fixtures, context } = loadRanking({
    enabled: true,
    filtersEnabled: true,
    showUnrated: true,
    sortMode: 'title',
  });

  assert.equal(context.WebnovelExtensionRuntime.route.page, 'ranking');
  assert.deepEqual(
    list.children.map((shell) => shell.querySelector('h3').textContent),
    ['Alpha', 'Beta', 'Gamma'],
  );
  assert.deepEqual(
    fixtures.map(({ shell }) => shell.style.display),
    ['grid', 'grid', 'grid'],
  );
});
