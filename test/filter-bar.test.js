const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, pageFixture } = require('./helpers/dom-fixture');

function addCard(list, id, title, tags, chapters = 20) {
  const card = list.appendChild(new Element('li', { className: 'g_book_item' }));
  card.appendChild(new Element('h3')).appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` }, text: title }));
  for (const tag of tags) card.appendChild(new Element('a', { attributes: { href: `/tags/${tag}` }, text: tag }));
  card.appendChild(new Element('span', { text: ` · Rating: 4.5 · ${chapters} chapters` }));
  return card;
}

async function loadBrowsePage() {
  const page = pageFixture('/stories', { settings: { readerWidth: 900 } });
  const section = page.body.appendChild(new Element('section'));
  const list = section.appendChild(new Element('ul'));
  addCard(list, 100001, 'Beta', ['Fantasy', 'Magic'], 80);
  addCard(list, 100002, 'Alpha', ['magic', 'Romance']);
  await page.load('filter-rules.js', 'list-filter.js', 'filter-bar.js');
  const bar = page.document.getElementById('storyshelf-filter-bar');
  assert.equal(section.children[0], bar);
  assert.equal(section.children[1], list);
  return { page, section, list, bar };
}

const count = (bar) => bar.querySelector('[role="status"]').textContent;
const tags = (bar) => bar.querySelectorAll('datalist option').map((option) => option.value);
const field = (bar, name) => bar.querySelector(`[name="${name}"]`);

async function fill(page, input, value) {
  input.value = value;
  await page.interact(input, 'change');
}

test('browse filters save tags on Enter or paste and immediately update visible results', async () => {
  const { page, bar } = await loadBrowsePage();
  const expand = bar.querySelector('[aria-expanded]');
  assert.equal(expand.getAttribute('aria-expanded'), 'false');
  await page.click(expand);
  assert.equal(expand.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(tags(bar), ['fantasy', 'magic', 'romance']);
  assert.equal(count(bar), 'Showing 2 of 2');

  const include = field(bar, 'includedTags');
  include.value = '#Fantasy';
  await page.interact(include, 'keydown', { key: 'Enter' });
  assert.deepEqual(Array.from(page.data.settings.includedTags), ['fantasy']);
  assert.equal(count(bar), 'Showing 1 of 2');
  const exclude = field(bar, 'excludedTags');
  await page.interact(exclude, 'paste', { clipboardData: { getData: () => 'Magic, romance' } });
  assert.deepEqual(Array.from(page.data.settings.excludedTags), ['magic', 'romance']);
  assert.equal(count(bar), 'Showing 0 of 2');
  await page.click(bar.querySelector('[aria-label="Remove Exclude: magic"]'));
  assert.deepEqual(Array.from(page.data.settings.excludedTags), ['romance']);
  assert.equal(count(bar), 'Showing 1 of 2');
  exclude.value = '# MAGIC';
  await page.interact(exclude, 'keydown', { key: ',' });
  assert.deepEqual(Array.from(page.data.settings.excludedTags), ['romance', 'magic']);
  assert.equal(count(bar), 'Showing 0 of 2');
  assert.equal(page.data.settings.readerWidth, 900);
});

test('the filter bar stays mounted through scrolling and remounts with a replaced list', async () => {
  const { page, section, list, bar } = await loadBrowsePage();
  const newcomer = addCard(list, 100003, 'Gamma', ['Academy', 'Magic']);
  page.domPass([newcomer]);
  assert.equal(section.children[0], bar);
  assert.equal(page.document.querySelectorAll('#storyshelf-filter-bar').length, 1);
  assert.equal(count(bar), 'Showing 3 of 3');
  assert.deepEqual(tags(bar), ['academy', 'fantasy', 'magic', 'romance']);
  const writes = page.writes();
  page.domPass([newcomer]);
  assert.equal(page.writes(), writes);

  section.remove();
  const next = page.body.appendChild(new Element('section'));
  const nextList = next.appendChild(new Element('ul'));
  addCard(nextList, 100004, 'Delta', ['cultivation']);
  page.domPass([next], [section]);
  assert.equal(next.children[0], bar);
  assert.equal(count(bar), 'Showing 1 of 1');
  assert.deepEqual(tags(bar), ['cultivation']);
});

test('text search matches title, author, and description without saving to settings', async () => {
  const { page, list, bar } = await loadBrowsePage();
  const third = addCard(list, 100003, 'Gamma', []);
  third.appendChild(new Element('p', { className: 'description', text: 'A tale about a clockwork city' }));
  // New cards arrive with their author and description present.
  const fourth = addCard(list, 100004, 'Delta', []);
  fourth.appendChild(new Element('p', { className: 'author', text: 'By Willow Gray' }));
  page.domPass([third, fourth]);
  const input = field(bar, 'search');
  for (const query of ['ALPHA', 'Willow Gray', 'clockwork city']) {
    input.value = query;
    await page.interact(input, 'input');
    assert.equal(count(bar), 'Showing 1 of 4');
    assert.equal(page.data.settings.search, undefined);
  }
  input.value = 'not found';
  await page.interact(input, 'input');
  assert.equal(count(bar), 'Showing 0 of 4');
  await page.click(bar.querySelector('[data-reset-filters]'));
  assert.equal(input.value, '');
  assert.equal(count(bar), 'Showing 4 of 4');
});

test('the segmented control keeps dimmed cards in the result count and saves the display mode', async () => {
  const { page, list, bar } = await loadBrowsePage();
  await fill(page, field(bar, 'minChapters'), '50');
  assert.equal(count(bar), 'Showing 1 of 2');
  const modes = bar.querySelector('[aria-label="Filtered books"]').querySelectorAll('button');
  const [hide, dim] = modes;
  assert.equal(hide.getAttribute('aria-pressed'), 'true');
  await page.click(dim);
  assert.equal(dim.getAttribute('aria-pressed'), 'true');
  assert.equal(hide.getAttribute('aria-pressed'), 'false');
  assert.equal(page.data.settings.filterMode, 'dim');
  assert.equal(count(bar), 'Showing 1 of 2');
  assert.equal(list.children[1].querySelector('.ss-filtered-badge').textContent, 'Filtered');
  await page.click(hide);
  assert.equal(list.children[1].querySelector('.ss-filtered-badge'), null);
  assert.equal(list.children[1].getAttribute('data-ss-filtered'), 'hide');
});

test('search resolves an author from visible book details when the card does not name one', async () => {
  const requested = [];
  const page = pageFixture('/stories', {}, {
    autoIntersect: false,
    fetch: async (url) => {
      const id = new URL(url, 'https://www.webnovel.com').searchParams.get('bookId');
      requested.push(id);
      return { ok: true, json: async () => ({ data: { bookInfo: { authorName: id === '100001' ? 'Alice North' : 'Bob South' } } }) };
    },
  });
  const list = page.body.appendChild(new Element('ul'));
  const one = addCard(list, 100001, 'Beta', [], 80);
  const two = addCard(list, 100002, 'Alpha', [], 80);
  await page.load('book-detail.js', 'filter-rules.js', 'list-filter.js', 'filter-bar.js');
  const bar = page.document.getElementById('storyshelf-filter-bar');
  await page.intersect(one);
  await page.intersect(two);
  assert.deepEqual(requested, []);
  const input = field(bar, 'search');
  input.value = 'Alice North';
  await page.interact(input, 'input');
  assert.deepEqual(requested, ['100001', '100002']);
  assert.equal(count(bar), 'Showing 1 of 2');
  assert.equal(two.getAttribute('data-ss-filtered'), 'hide');
  assert.equal(one.getAttribute('data-ss-filtered'), null);
});

test('cards per row saves from the filter bar, survives reset and hides without the card grid', async () => {
  const { page, bar } = await loadBrowsePage();
  const columns = field(bar, 'browseColumns');
  assert.equal(columns.value, '0');
  assert.equal(columns.parentElement.hidden, false);
  await fill(page, columns, '6');
  assert.equal(page.data.settings.browseColumns, 6);
  await page.click(bar.querySelector('[data-reset-filters]'));
  assert.equal(page.data.settings.browseColumns, 6);
  await page.settings({ cardGrid: false });
  assert.equal(columns.parentElement.hidden, true);
});

test('switch, numeric rules, sort and reset apply from the browse page', async () => {
  const { page, list, bar } = await loadBrowsePage();
  const titles = () => list.children.map((card) => card.querySelector('h3').textContent);
  await page.click(bar.querySelector('[aria-expanded]'));
  await fill(page, field(bar, 'minChapters'), '50');
  assert.equal(count(bar), 'Showing 1 of 2');
  const toggle = field(bar, 'filtersEnabled');
  toggle.checked = false;
  await page.interact(toggle, 'change');
  assert.equal(count(bar), 'Showing 2 of 2');
  await fill(page, field(bar, 'sortMode'), 'title');
  assert.deepEqual(titles(), ['Alpha', 'Beta']);
  await page.click(bar.querySelector('[data-reset-filters]'));
  assert.deepEqual(titles(), ['Beta', 'Alpha']);
  assert.equal(page.data.settings.minChapters, 0);
  assert.equal(page.data.settings.filtersEnabled, true);
  assert.equal(page.data.settings.readerWidth, 900);
});
