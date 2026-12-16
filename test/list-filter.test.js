const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, pageFixture } = require('./helpers/dom-fixture');

const layouts = [
  ['/stories', 'stories-list', 'article', 'g_book_item', true],
  ['/ranking', 'ranking-list', 'section', 'g_hr', true],
  ['/search', 'search-results', 'div', 'g_col', true],
  ['/genre/fantasy', 'genre-list', 'article', 'g_book_item'],
  ['/genres/fantasy', 'genre-list', 'article', 'g_book_item'],
  ['/category/fantasy', 'category-results', 'li', 'category-book'],
  ['/categories/fantasy', 'category-results', 'li', 'category-book'],
  ['/tag/fantasy', 'tag-grid', 'li', 'g_col'],
  ['/tags/fantasy', 'tag-grid', 'li', 'g_col'],
  ['/library-list', 'lib-books', 'li', ''],
];

function bookCard(list, shape, { id, title, tags = [], rating = '4.5', chapters = '120', stones = '1,200', excerpt = '' }) {
  const [, , tag, className, wrapped] = shape;
  const card = new Element(tag, { className, text: excerpt });
  const shell = wrapped ? new Element('li', { display: 'grid' }) : card;
  if (wrapped) shell.appendChild(card);
  const href = `/book/${title}_${id}`;
  card.appendChild(new Element('a', { attributes: { href } })).appendChild(new Element('img'));
  card.appendChild(new Element('h3')).appendChild(new Element('a', { attributes: { href }, text: title }));
  for (const [slug, label] of tags) {
    card.appendChild(new Element('a', { attributes: { href: `/tag/${slug}` }, text: label }));
  }
  card.appendChild(new Element('span', { text: ` Rating: ${rating} · ${chapters} chapters · Power Stones: ${stones}` }));
  list.appendChild(shell);
  return shell;
}

const files = ['filter-rules.js', 'list-filter.js'];
const hidden = (shell) => shell.matches('[data-ss-filtered="hide"]');
const titles = (list) => list.children.map((shell) => shell.querySelector('h3').textContent);

for (const shape of layouts) {
  test(`${shape[0]} filters and sorts its cards`, async () => {
    const hasPageTag = shape[0].includes('fantasy');
    const page = pageFixture(shape[0], { settings: {
      includedTags: ['fantasy'], excludedTags: ['harem'], minRating: 4, minChapters: 100, minStones: 1000, sortMode: 'title',
    } });
    const list = page.body.appendChild(new Element('ul', { className: shape[1] }));
    const goodTags = hasPageTag ? [] : [['fantasy', 'Fantasy']];
    const good = bookCard(list, shape, { id: 100001, title: 'Beta', tags: goodTags });
    const excluded = bookCard(list, shape, { id: 100002, title: 'Alpha', tags: [['harem-novel', '']] });
    const low = bookCard(list, shape, { id: 100003, title: 'Gamma', tags: goodTags, chapters: '33' });
    await page.load(...files);
    assert.deepEqual(titles(list), ['Alpha', 'Beta', 'Gamma']);
    assert.deepEqual([good, excluded, low].map(hidden), [false, true, true]);
    const display = excluded.style.display;
    await page.settings({ filtersEnabled: false });
    assert.deepEqual([good, excluded, low].map(hidden), [false, false, false]);
    assert.equal(excluded.style.display, display);
    assert.deepEqual(titles(list), ['Alpha', 'Beta', 'Gamma']);
  });
}

test('excludes books in the site header and footer from the filter count and card actions', async () => {
  const page = pageFixture('/stories');
  const header = page.body.appendChild(new Element('header', { className: 'g_header' }));
  const list = page.body.appendChild(new Element('ul'));
  const footer = page.body.appendChild(new Element('footer', { className: 'g_footer' }));
  const fakeHeader = bookCard(header, layouts[0], { id: 100001, title: 'Header' });
  const result = bookCard(list, layouts[0], { id: 100002, title: 'Result' });
  const fakeFooter = bookCard(footer, layouts[0], { id: 100003, title: 'Footer' });
  await page.load(...files, 'filter-bar.js', 'mark-controls.js');
  assert.equal(page.document.getElementById('storyshelf-filter-bar').querySelector('[role="status"]').textContent, 'Showing 1 of 1');
  assert.ok(result.querySelector('.ss-card-marks'));
  assert.equal(fakeHeader.querySelector('.ss-card-marks'), null);
  assert.equal(fakeFooter.querySelector('.ss-card-marks'), null);
  assert.equal(header.hasAttribute('data-ss-list'), false);
  assert.equal(footer.hasAttribute('data-ss-list'), false);
});

test('filters comic ranking cards by title and saved state without applying novel tag rules', async () => {
  const page = pageFixture('/ranking/comic/all_time/comic_power_rank', { settings: { includedTags: ['cultivation'] } });
  const menu = page.body.appendChild(new Element('ul'));
  const menuItem = menu.appendChild(new Element('li'));
  menuItem.appendChild(new Element('a', { attributes: { href: '/ranking/comic/all_time/comic_power_rank' }, text: 'Power' }));
  const list = page.body.appendChild(new Element('div', { className: 'j_rank_wrapper' }));
  const comic = (id, title) => {
    const row = list.appendChild(new Element('section', { className: 'df g_hr' }));
    const href = `/comic/${title.toLowerCase()}_${id}`;
    row.appendChild(new Element('a', { className: 'g_thumb', attributes: { href } })).appendChild(new Element('img'));
    row.appendChild(new Element('h3')).appendChild(new Element('a', { attributes: { href }, text: title }));
    return row;
  };
  const first = comic('10000100000000001', 'Orchard');
  await page.load(...files, 'filter-bar.js', 'mark-controls.js');
  const bar = page.document.getElementById('storyshelf-filter-bar');
  const count = () => bar.querySelector('[role="status"]').textContent;
  assert.equal(count(), 'Showing 1 of 1');
  assert.equal(menuItem.querySelector('button'), null);
  const include = bar.querySelector('[name="includedTags"]');
  assert.equal(include.hasAttribute('list'), false);
  assert.equal(include.parentElement.hasAttribute('hidden'), true);

  const second = comic('10000100000000002', 'Harbor');
  page.domPass([second]);
  assert.equal(count(), 'Showing 2 of 2');
  const search = bar.querySelector('[name="search"]');
  search.value = 'harbor';
  await page.interact(search, 'input');
  assert.equal(count(), 'Showing 1 of 2');
  assert.equal(hidden(first), true);
  assert.equal(hidden(second), false);

  await page.click(second.querySelector('[aria-label="Block"]'));
  assert.equal(page.data.books['10000100000000002'].mark, 'block');
  assert.equal(page.data.books['10000100000000002'].title, 'Harbor');
  assert.equal(page.data.books['10000100000000002'].comicPath, '/comic/harbor_10000100000000002');
  assert.equal(count(), 'Showing 0 of 2');
});

test('uses cached metadata for settings changes and does no DOM writes on an unchanged pass', async () => {
  const page = pageFixture('/stories', { settings: { minChapters: 100, sortMode: 'chapters' } });
  const list = page.body.appendChild(new Element('ul'));
  const shape = layouts[0];
  const small = bookCard(list, shape, { id: 100001, title: 'Small', chapters: '50' });
  const large = bookCard(list, shape, { id: 100002, title: 'Large' });
  await page.load(...files, 'mark-controls.js', 'progress-tracker.js');
  await page.books({ 100002: { chapter: 12, totalChapters: 120 } });
  assert.deepEqual(titles(list), ['Large', 'Small']);
  assert.equal(hidden(small), true);
  const writes = page.writes();
  page.domPass([large, small]);
  assert.equal(page.writes(), writes);

  const card = small.querySelector('article');
  const readText = Object.getOwnPropertyDescriptor(Element.prototype, 'textContent').get;
  let reads = 0;
  Object.defineProperty(card, 'textContent', { get() { reads++; return readText.call(this); } });
  const newest = bookCard(list, shape, { id: 100003, title: 'Newest', chapters: '140' });
  page.domPass([newest]);
  assert.deepEqual(titles(list), ['Newest', 'Large', 'Small']);
  assert.equal(hidden(newest), false);
  await page.settings({ minChapters: 25, sortMode: 'chaptersAsc' });
  assert.deepEqual(titles(list), ['Small', 'Large', 'Newest']);
  assert.equal(hidden(small), false);
  assert.equal(reads, 0);

  list.remove();
  const newList = page.body.appendChild(new Element('ul'));
  const replacement = bookCard(newList, shape, { id: 100005, title: 'Replacement', chapters: '5' });
  page.domPass([newList], [list]);
  assert.equal(hidden(replacement), true);
  await page.settings({ enabled: false });
  assert.equal(hidden(replacement), false);
});

test('keeps unknown statistics last in both chapter sort directions and filters them only when requested', async () => {
  const page = pageFixture('/stories', { settings: { minChapters: 10, sortMode: 'chaptersAsc' } });
  const list = page.body.appendChild(new Element('ul'));
  const unknown = bookCard(list, layouts[0], { id: 100001, title: 'Unknown', chapters: 'N/A', excerpt: 'Chapter 99' });
  bookCard(list, layouts[0], { id: 100002, title: 'Long', chapters: '150' });
  bookCard(list, layouts[0], { id: 100003, title: 'Short', chapters: '25' });
  await page.load(...files);
  assert.deepEqual(titles(list), ['Short', 'Long', 'Unknown']);
  assert.equal(hidden(unknown), false);
  await page.settings({ sortMode: 'chapters', showUnrated: false });
  assert.deepEqual(titles(list), ['Long', 'Short', 'Unknown']);
  assert.equal(hidden(unknown), true);
});

test('uses explicit tags instead of prose and reacts to blocked and saved books', async () => {
  const page = pageFixture('/stories', { settings: { includedTags: ['#weak-to-strong', 'academy'], excludedTags: ['harem'] } });
  const list = page.body.appendChild(new Element('ul'));
  const explicit = bookCard(list, layouts[0], {
    id: 100001, title: 'Explicit', tags: [['weaktostrong', 'WEAKTOSTRONG'], ['academy', 'Academy']], excerpt: 'Harem romance',
  });
  const incomplete = bookCard(list, layouts[0], { id: 100002, title: 'Missing Academy', tags: [['weaktostrong', '']] });
  const prose = bookCard(list, layouts[0], { id: 100003, title: 'Prose', excerpt: 'A WEAKTOSTRONG adventure in an academy' });
  await page.load(...files);
  assert.deepEqual([explicit, incomplete, prose].map(hidden), [false, true, false]);
  await page.books({ 100001: { mark: 'block', inLibrary: true }, 100003: { mark: 'like', inLibrary: true } });
  assert.deepEqual([explicit, prose].map(hidden), [true, false]);
  await page.settings({ showBlocked: true });
  assert.equal(hidden(explicit), false);
  await page.settings({ hideLibraryBooks: true });
  assert.deepEqual([explicit, prose].map(hidden), [true, true]);
});

test('skips native library books without hiding books only saved for later', async () => {
  const page = pageFixture('/stories', {
    settings: { hideLibraryBooks: true },
    books: { 100001: { readLater: true }, 100002: { inLibrary: true } },
  });
  const list = page.body.appendChild(new Element('ul'));
  const later = bookCard(list, layouts[0], { id: 100001, title: 'Later' });
  const owned = bookCard(list, layouts[0], { id: 100002, title: 'Owned' });
  await page.load(...files);
  assert.equal(hidden(later), false);
  assert.equal(hidden(owned), true);
});

test('treats a ranking row with separate cover and title containers as one card', async () => {
  const page = pageFixture('/ranking', {
    settings: { minChapters: 50, showUnrated: false },
    books: { 100001: { chapter: 5 } },
  });
  const row = page.body.appendChild(new Element('li'));
  const cover = row.appendChild(new Element('section', { className: 'g_hr' }));
  const title = row.appendChild(new Element('div', { className: 'g_col ranking-book' }));
  for (const parent of [cover, title]) {
    const link = parent.appendChild(new Element('a', { attributes: { href: '/book/Test_100001' } }));
    link.appendChild(new Element(parent === cover ? 'img' : 'h3', { text: 'Test' }));
  }
  title.appendChild(new Element('span', { text: ' 80 chapters' }));
  await page.load(...files, 'mark-controls.js', 'progress-tracker.js');
  assert.equal(hidden(row), false);
  assert.equal(row.querySelectorAll('.ss-card-marks').length, 1);
  assert.equal(row.querySelectorAll('.ss-card-progress').length, 1);
});

test('cycles a tag across matching cards and keeps its native link', async () => {
  const page = pageFixture('/stories', { settings: { filterMode: 'dim' } });
  const list = page.body.appendChild(new Element('ul'));
  const shape = layouts[0];
  const first = bookCard(list, shape, { id: 100001, title: 'A', tags: [['fantasy-novel', '# Fantasy']] });
  const second = bookCard(list, shape, { id: 100002, title: 'B', tags: [['fantasy', 'FANTASY']] });
  const third = bookCard(list, shape, { id: 100003, title: 'C', tags: [['romance', 'Romance']] });
  await page.load(...files);
  const chip = first.querySelector('button.ss-chip');
  const other = second.querySelector('button.ss-chip');
  assert.ok(first.querySelector('a[href="/tag/fantasy-novel"]'));
  for (const [state, included, excluded, dimmed] of [
    ['exclude', [], ['fantasy'], [first, second]],
    ['include', ['fantasy'], [], [third]],
    ['off', [], [], []],
  ]) {
    await page.click(chip);
    assert.deepEqual(Array.from(page.data.settings.includedTags), included);
    assert.deepEqual(Array.from(page.data.settings.excludedTags), excluded);
    assert.equal(chip.dataset.state, state);
    assert.equal(other.dataset.state, state);
    assert.deepEqual([first, second, third].filter((card) => card.dataset.ssFiltered === 'dim'), dimmed);
  }
});

test('blocks authors using card text first, then detail identity, and fetches only intersecting candidates', async () => {
  const requested = [];
  const page = pageFixture('/stories', {
    settings: { blockedAuthors: [{ id: '77', name: 'Blocked Author' }], minChapters: 30 },
  }, {
    autoIntersect: false,
    fetch: async (url) => {
      const id = new URL(url, 'https://www.webnovel.com').searchParams.get('bookId');
      requested.push(id);
      return { ok: true, json: async () => ({ data: { bookInfo: {
        chapterNum: id === '100003' ? 21 : 80, authorId: id === '100002' ? '77' : '78', authorName: 'Other Author',
      } } }) };
    },
  });
  const list = page.body.appendChild(new Element('ul'));
  const shape = layouts[0];
  const text = bookCard(list, shape, { id: 100001, title: 'Text', chapters: 'N/A' });
  text.querySelector('article').appendChild(new Element('p', { className: 'author', text: 'By Blocked AUTHOR' }));
  const detail = bookCard(list, shape, { id: 100002, title: 'Detail', chapters: 'N/A' });
  const short = bookCard(list, shape, { id: 100003, title: 'Short', chapters: 'N/A', excerpt: 'The last 500 chapters told her story.' });
  const offscreen = bookCard(list, shape, { id: 100004, title: 'Far', chapters: 'N/A' });
  await page.load('book-detail.js', ...files);
  assert.equal(hidden(text), true);
  assert.deepEqual(requested, []);
  await page.intersect(text);
  await page.intersect(detail);
  await page.intersect(short);
  assert.deepEqual(requested.sort(), ['100002', '100003']);
  assert.deepEqual([text, detail, short, offscreen].map(hidden), [true, true, true, false]);
  await page.settings({ filterMode: 'dim' });
  assert.deepEqual([text, detail, short, offscreen].map(hidden), [false, false, false, false]);
  assert.equal(detail.querySelector('.ss-filtered-badge').textContent, 'Filtered');
  assert.equal(detail.querySelector('.ss-chapter-count').textContent, '80 chapters');
  assert.equal(short.querySelector('.ss-chapter-count').textContent, '21 chapters');
  await page.settings({ filtersEnabled: false });
  await page.intersect(offscreen);
  assert.deepEqual(requested, ['100002', '100003']);
  assert.equal(detail.querySelector('.ss-filtered-badge'), null);
});

test('sorts by rating or stones without breaking ties', async () => {
  const page = pageFixture('/stories', { settings: { sortMode: 'rating' } });
  const list = page.body.appendChild(new Element('ul'));
  bookCard(list, layouts[0], { id: 100001, title: 'First', rating: 4, stones: 900 });
  bookCard(list, layouts[0], { id: 100002, title: 'Second', rating: 4.8, stones: 900 });
  bookCard(list, layouts[0], { id: 100003, title: 'Third', rating: 4.8, stones: '1,100' });
  await page.load(...files);
  assert.deepEqual(titles(list), ['Second', 'Third', 'First']);
  await page.settings({ sortMode: 'stones' });
  assert.deepEqual(titles(list), ['Third', 'Second', 'First']);
});
