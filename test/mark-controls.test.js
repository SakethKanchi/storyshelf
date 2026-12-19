const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, pageFixture } = require('./helpers/dom-fixture');

function card(parent, id, title) {
  const article = parent.appendChild(new Element('article', { className: 'g_book_item' }));
  const cover = article.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
  cover.appendChild(new Element('img', { attributes: { src: '/cover.jpg' } }));
  article.appendChild(new Element('h3', { text: title }));
  return { article, cover };
}

const buttons = (group) => group.querySelectorAll('button').map((button) => button.getAttribute('aria-label') || button.textContent);

test('keeps accessible icon buttons outside cover links and adds them to newly loaded cards', async () => {
  const page = pageFixture('/stories');
  const { article, cover } = card(page.body, 123456, 'Novel');
  article.style.position = 'absolute';
  await page.load('mark-controls.js');
  const bar = article.querySelector('.ss-card-marks');
  assert.equal(bar.parentElement, article);
  assert.equal(cover.querySelector('button'), null);
  assert.equal(article.style.position, 'absolute');
  assert.deepEqual(buttons(bar), ['Like', 'Not for me', 'Block', 'Read later']);
  const like = bar.querySelector('[data-mark="like"]');
  assert.equal(like.getAttribute('aria-pressed'), 'false');
  await page.click(like);
  assert.equal(like.getAttribute('aria-pressed'), 'true');
  assert.equal(like.textContent, '');
  assert.equal(page.data.books[123456].title, 'Novel');
  assert.equal(page.data.books[123456].cover, '/cover.jpg');
  await page.click(like);
  assert.equal(like.getAttribute('aria-pressed'), 'false');
  assert.equal(page.data.books[123456], undefined);

  const next = card(page.body, 789012, 'New Novel').article;
  page.domPass([next]);
  assert.deepEqual(buttons(next), ['Like', 'Not for me', 'Block', 'Read later']);
  const bookmark = next.querySelector('[aria-label="Read later"]');
  await page.click(bookmark);
  assert.equal(bookmark.getAttribute('aria-pressed'), 'true');
  assert.equal(page.data.books[789012].readLater, true);
  assert.equal(page.data.books[789012].title, 'New Novel');
  await page.click(bookmark);
  assert.equal(bookmark.getAttribute('aria-pressed'), 'false');
  assert.equal(page.data.books[789012], undefined);
  await page.settings({ enabled: false });
  assert.equal(page.body.querySelector('button'), null);
  assert.equal(article.style.position, 'absolute');
});

test('shows one ribbon per card for the strongest state and removes it for not-for-me books', async () => {
  const page = pageFixture('/stories', { books: { 111111: { chapter: 40, followed: true } } });
  const reading = card(page.body, 111111, 'Reading Novel').article;
  const { article } = card(page.body, 222222, 'Other Novel');
  await page.load('mark-controls.js');
  const ribbon = (node) => node.querySelector('.ss-ribbon');
  assert.equal(ribbon(reading).dataset.kind, 'reading');
  assert.equal(ribbon(reading).textContent, 'Reading');
  assert.equal(ribbon(article), null);

  await page.click(article.querySelector('[aria-label="Read later"]'));
  assert.equal(ribbon(article).dataset.kind, 'later');
  await page.click(article.querySelector('[data-mark="like"]'));
  assert.equal(ribbon(article).dataset.kind, 'like');
  assert.equal(ribbon(article).textContent, 'Liked');
  await page.click(article.querySelector('[data-mark="dislike"]'));
  assert.equal(ribbon(article), null);
});

test('puts progress and persistent labeled actions in one row directly after the native title row', async () => {
  const page = pageFixture('/book/Novel_123456', { books: { 123456: { mark: 'like', chapter: 113 } } });
  const info = page.body.appendChild(new Element('div', { className: 'det-info' }));
  const column = info.appendChild(new Element('div', { className: '_mn g_col _8 pr' }));
  const titleRow = column.appendChild(new Element('div', { className: 'df aic' }));
  titleRow.appendChild(new Element('h1', { text: 'Novel title' }));
  const detail = column.appendChild(new Element('div', { className: 'det-hd-detail' }));
  const byline = column.appendChild(new Element('address'));
  byline.appendChild(new Element('a', { attributes: { href: '/profile/77' }, text: 'Test Author' }));
  await page.load('mark-controls.js', 'progress-tracker.js');
  const row = page.body.querySelector('.ss-book-actions');
  assert.deepEqual(column.children, [titleRow, row, detail]);
  assert.deepEqual(titleRow.children.map((child) => child.tagName), ['H1']);
  assert.equal(row.children[0].textContent, 'Reading progress: chapter 113');
  assert.deepEqual(buttons(row), ['Like', 'Not for me', 'Block', 'Read later', 'Follow', 'Block author']);
  assert.equal(byline.parentElement.querySelector('[data-action="blockAuthor"]'), row.querySelector('[data-action="blockAuthor"]'));
  const like = row.querySelector('[data-mark="like"]');
  assert.equal(like.getAttribute('aria-pressed'), 'true');
  const follow = row.querySelector('[data-action="follow"]');
  await page.click(follow);
  assert.equal(page.data.books[123456].followed, true);
  assert.equal(page.data.books[123456].title, 'Novel title');
  assert.equal(follow.getAttribute('aria-pressed'), 'true');
  assert.equal(like.textContent, 'Like');
  assert.equal(row.querySelector('[data-action="follow"]'), follow);
  const blockAuthor = row.querySelector('[data-action="blockAuthor"]');
  await page.click(blockAuthor);
  assert.equal(blockAuthor.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(Array.from(page.data.settings.blockedAuthors, (a) => [a.id, a.name]), [['77', 'Test Author']]);
  await page.click(blockAuthor);
  assert.equal(blockAuthor.getAttribute('aria-pressed'), 'false');
  assert.equal(page.data.settings.blockedAuthors.length, 0);
  await page.settings({ enabled: false });
  assert.deepEqual(column.children, [titleRow, detail, byline]);
});

test('the split menu and book row share a read-later toggle and the native action stays separate', async () => {
  const page = pageFixture('/book/novel_123456', { books: { 123456: { inLibrary: true } } });
  const info = page.body.appendChild(new Element('div', { className: 'det-info' }));
  info.appendChild(new Element('h1', { text: 'A novel' }));
  const native = info.appendChild(new Element('a', { className: 'g_bt_add_lib j_add_to_library', text: 'In Library' }));
  await page.load('mark-controls.js');
  const trigger = info.querySelector('[aria-label="Library options"]');
  const menu = page.document.getElementById(trigger.getAttribute('aria-controls'));
  const item = menu.querySelector('[role="menuitemcheckbox"]');
  const bookmark = page.body.querySelector('.ss-book-actions [aria-label="Read later"]');

  assert.equal(native.querySelector('button'), null);
  assert.equal(native.nextElementSibling, trigger.parentElement);
  await page.click(trigger);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(menu.hasAttribute('hidden'), false);
  assert.equal(item.getAttribute('aria-checked'), 'false');
  await page.click(item);
  assert.equal(page.data.books[123456].readLater, true);
  assert.equal(page.data.books[123456].inLibrary, true);
  assert.equal(item.getAttribute('aria-checked'), 'true');
  assert.equal(bookmark.getAttribute('aria-pressed'), 'true');

  await page.interact(item, 'keydown', { key: 'Escape' });
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(menu.hasAttribute('hidden'), true);
  await page.click(trigger);
  await page.click(native);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(menu.hasAttribute('hidden'), true);

  await page.click(bookmark);
  assert.equal(page.data.books[123456].readLater, false);
  assert.equal(item.getAttribute('aria-checked'), 'false');
  assert.equal(bookmark.getAttribute('aria-pressed'), 'false');
  await page.click(trigger);
  const replacement = info.appendChild(new Element('a', { className: 'g_bt_add_lib', text: 'In Library' }));
  native.remove();
  page.domPass([replacement], [native]);
  const replacementTrigger = info.querySelector('[aria-label="Library options"]');
  assert.equal(trigger.isConnected, false);
  assert.equal(replacement.nextElementSibling, replacementTrigger.parentElement);
  await page.click(replacementTrigger);
  assert.equal(replacementTrigger.getAttribute('aria-expanded'), 'true');
  await page.settings({ enabled: false });
  assert.equal(info.querySelector('[aria-label="Library options"]'), null);
  assert.equal(native.textContent, 'In Library');
});

test('adds the split menu to the chapter header when WebNovel provides its native action', async () => {
  const page = pageFixture('/book/novel_123456/chapter_234567');
  const header = page.body.appendChild(new Element('div', { className: 'cha-header' }));
  page.body.appendChild(new Element('h1', { text: 'Chapter 2' }));
  await page.load('mark-controls.js');
  const native = header.appendChild(new Element('a', { className: 'j_add_to_library', text: 'Add to Library' }));
  page.domPass([native]);
  const trigger = header.querySelector('[aria-label="Library options"]');
  await page.interact(trigger, 'keydown', { key: 'ArrowDown' });
  const item = header.querySelector('[role="menuitemcheckbox"]');
  await page.click(item);
  assert.equal(page.data.books[123456].readLater, true);
  assert.equal(item.getAttribute('aria-checked'), 'true');
});
