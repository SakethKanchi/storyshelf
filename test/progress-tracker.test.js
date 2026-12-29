const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, pageFixture } = require('./helpers/dom-fixture');

function card(body, id) {
  const article = body.appendChild(new Element('article', { className: 'g_col' }));
  article.appendChild(new Element('a', { attributes: { href: `/book/story_${id}` } }));
  article.appendChild(new Element('h3', { text: 'Saved story' }));
  return article;
}

const badge = (card) => card.querySelector('.ss-card-progress.ss-badge');

test('shows current progress on existing and incoming cards and clears it when the book is removed', async () => {
  const page = pageFixture('/stories', { books: { 100001: { chapter: 12, totalChapters: 40 }, 100002: { chapter: 6 } } });
  const first = card(page.body, 100001);
  await page.load('progress-tracker.js');
  assert.equal(badge(first).textContent, 'Chapter 12 / 40');
  const next = card(page.body, 100002);
  page.domPass([next]);
  assert.equal(badge(next).textContent, 'Chapter 6');
  await page.books({ 100001: { chapter: 14, totalChapters: 40 } });
  assert.equal(badge(first).textContent, 'Chapter 14 / 40');
  assert.equal(badge(next), null);
});

test('shows zero reading progress for a book that has not been started', async () => {
  const page = pageFixture('/book/story_100001');
  page.body.appendChild(new Element('h1', { text: 'New story' }));
  await page.load('progress-tracker.js');
  assert.equal(page.body.querySelector('.ss-book-progress').textContent, 'Reading progress: chapter 0');
  assert.equal(page.data.books, undefined);
});

test('reading a chapter lowers the saved new-chapter count to what is left', async () => {
  const page = pageFixture('/book/story_100001/chapter-93', {
    books: { 100001: { title: 'Saved story', chapter: 89, totalChapters: 95, freshChapters: 6 } },
  });
  page.body.appendChild(new Element('h1', { text: 'Chapter 93' }));
  await page.load('progress-tracker.js');
  assert.equal(page.data.books[100001].chapter, 93);
  assert.equal(page.data.books[100001].freshChapters, 2);
});

test('records chapters for saved books and never sends progress backwards', async () => {
  const page = pageFixture('/book/story_100001/chapter-12', { books: { 100001: { mark: 'like', chapter: 8 } } });
  const heading = page.body.appendChild(new Element('h1', { text: 'Chapter 12' }));
  page.body.appendChild(new Element('a', { attributes: { href: '/book/story_100001' }, text: 'Saved story' }));
  page.body.appendChild(new Element('span', { text: ' 40 chapters' }));
  await page.load('progress-tracker.js');
  assert.equal(page.data.books[100001].chapter, 12);
  assert.equal(page.data.books[100001].title, 'Saved story');
  assert.equal(page.data.books[100001].totalChapters, 40);
  assert.ok(page.data.books[100001].lastReadAt > 0);
  heading.textContent = 'Chapter 3';
  await page.navigate('/book/story_100001/chapter-3');
  assert.equal(page.data.books[100001].chapter, 12);
  assert.equal(page.body.querySelector('.ss-book-progress').textContent, 'Reading progress: chapter 12 / 40');
});
