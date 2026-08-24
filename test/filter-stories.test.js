const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, loadSources } = require('./helpers/dom-fixture');


function makeStory({ id, title, tags = [], rating, chapters, stones, display = 'grid' }) {
  const shell = new Element('li', { display });
  const card = new Element('article', { className: 'g_book_item g_col' });
  card.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
  card.appendChild(new Element('h3', { text: title }));
  tags.forEach((tag) => {
    card.appendChild(new Element('a', { attributes: { href: `/tags/${tag}` }, text: tag }));
  });
  const metadata = [
    `Rating: ${rating == null ? 'N/A' : rating}`,
    chapters == null ? 'Chapters: N/A' : `${chapters} chapters`,
    stones == null ? 'Stones: N/A' : `${stones} stones`,
  ].join(' · ');
  card.appendChild(new Element('span', { text: metadata }));
  shell.appendChild(card);
  return shell;
}

function loadStories({ stories, settings, books = {} }) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'stories-list' });
  stories.forEach((story) => list.appendChild(makeStory(story)));
  body.appendChild(list);

  const data = { books, settings: { ...settings } };
  const listeners = [];
  const runtime = { route: { kind: 'list', page: 'stories' }, settings: data.settings };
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
    location: { pathname: '/stories' },
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: runtime,
    WebnovelExtensionOnRuntime(listener) {
      listeners.push(listener);
      listener(runtime);
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']);

  return {
    context,
    list,
    shells: list.children,
    data,
    updateSettings(nextSettings) {
      runtime.settings = { ...runtime.settings, ...nextSettings };
      data.settings = runtime.settings;
      listeners.forEach((listener) => listener(runtime));
    },
  };
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function titles(shells) {
  return shells.map((shell) => shell.querySelector('h3').textContent);
}

test('filters stories cards by included and excluded tags', async () => {
  const fixture = loadStories({
    stories: [
      { id: '100001', title: 'Magic Quest', tags: ['magic', 'adventure'], rating: 4.5, chapters: 80, stones: 600 },
      { id: '100002', title: 'Harem Quest', tags: ['magic', 'harem'], rating: 4.5, chapters: 80, stones: 600 },
      { id: '100003', title: 'Plain Quest', tags: ['adventure'], rating: 4.5, chapters: 80, stones: 600 },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      includedTags: ['magic'],
      excludedTags: ['harem'],
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();

  assert.equal(fixture.context.WebnovelExtensionRuntime.route.page, 'stories');
  assert.equal(fixture.shells.length, 3, 'stories layout discovers each one-book shell');
  assert.equal(fixture.shells[0].style.display, 'grid');
  assert.equal(fixture.shells[1].style.display, 'none');
  assert.equal(fixture.shells[2].style.display, 'none');
});

test('applies stories minimum rating, chapters, and stones thresholds', async () => {
  const fixture = loadStories({
    stories: [
      { id: '110001', title: 'All Thresholds Met', rating: 4.5, chapters: 120, stones: 900 },
      { id: '110002', title: 'Rating Too Low', rating: 3.9, chapters: 120, stones: 900 },
      { id: '110003', title: 'Chapters Too Low', rating: 4.5, chapters: 99, stones: 900 },
      { id: '110004', title: 'Stones Too Low', rating: 4.5, chapters: 120, stones: 899 },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      minRating: 4,
      minChapters: 100,
      minStones: 900,
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();

  assert.deepEqual(fixture.shells.map((shell) => shell.style.display), ['grid', 'none', 'none', 'none']);
});

test('hides saved stories when the library-hiding setting is enabled', async () => {
  const fixture = loadStories({
    stories: [
      { id: '120001', title: 'Not Saved', rating: 4, chapters: 40, stones: 400 },
      { id: '120002', title: 'Saved Story', rating: 4, chapters: 40, stones: 400 },
    ],
    books: {
      '120002': { mark: 'like', updatedAt: 1 },
    },
    settings: {
      enabled: true,
      filtersEnabled: true,
      hideLibraryBooks: true,
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();

  assert.equal(fixture.shells[0].style.display, 'grid');
  assert.equal(fixture.shells[1].style.display, 'none');
});

test('sorts stories shells in the configured order', async () => {
  const fixture = loadStories({
    stories: [
      { id: '130001', title: 'Middle Story', rating: 4, chapters: 40, stones: 400 },
      { id: '130002', title: 'Longest Story', rating: 4, chapters: 120, stones: 1200 },
      { id: '130003', title: 'Shortest Story', rating: 4, chapters: 10, stones: 100 },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      showUnrated: true,
      sortMode: 'chaptersAsc',
    },
  });
  await settle();

  assert.deepEqual(titles(fixture.shells), ['Shortest Story', 'Middle Story', 'Longest Story']);
});

test('restores the original stories shell display after settings change', async () => {
  const fixture = loadStories({
    stories: [
      { id: '140001', title: 'Visible Story', tags: ['magic'], rating: 4, chapters: 40, stones: 400, display: 'flex' },
      { id: '140002', title: 'Temporarily Hidden', tags: ['harem'], rating: 4, chapters: 40, stones: 400, display: 'grid' },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      excludedTags: ['harem'],
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();
  assert.equal(fixture.shells[0].style.display, 'flex');
  assert.equal(fixture.shells[1].style.display, 'none');

  fixture.updateSettings({ excludedTags: [] });
  await settle();

  assert.equal(fixture.shells[0].style.display, 'flex');
  assert.equal(fixture.shells[1].style.display, 'grid');
});
