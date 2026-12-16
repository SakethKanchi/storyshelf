const assert = require('node:assert/strict');
const test = require('node:test');
const { loadSource } = require('./helpers/dom-fixture');

const context = { URL };
loadSource(context, 'route-gate.js');
const { classify } = context.WebnovelExtensionRoute;
const desktop = 'https://www.webnovel.com';

test('classifies list URLs including aliases', () => {
  for (const [path, page] of [
    ['stories/novel-fantasy', 'stories'], ['ranking', 'ranking'], ['search?keyword=magic', 'search'],
    ['genre/fantasy', 'genre'], ['genres/fantasy', 'genre'], ['tags/fantasy', 'tags'],
    ['tag/fantasy', 'tags'], ['category/novel', 'category'], ['categories/novel', 'category'],
    ['library-list/123', 'library-list'],
  ]) {
    const route = classify(`${desktop}/${path}`);
    assert.equal(route.kind, 'list', path);
    assert.equal(route.page, page, path);
  }
});

test('classifies book details without tracking them as chapters', () => {
  const book = `${desktop}/book/Shadow_123456789`;
  assert.equal(classify(`${book}/reviews`).kind, 'book');
  const chapter = classify(`${book}/chapter_1`);
  assert.equal(chapter.kind, 'chapter');
  assert.equal(chapter.rawBookId, 'Shadow_123456789');
  assert.equal(chapter.chapterSegment, 'chapter_1');
});

test('classifies comic details and chapters without treating catalog as a chapter', () => {
  const comic = `${desktop}/comic/Example_123`;
  assert.equal(classify(`${desktop}/comic`).kind, 'passive');
  assert.equal(classify(comic).kind, 'book');
  assert.equal(classify(`${comic}/catalog`).kind, 'book');
  const chapter = classify(`${comic}/episode_456`);
  assert.equal(chapter.kind, 'chapter');
  assert.equal(chapter.rawBookId, 'Example_123');
  assert.equal(chapter.chapterSegment, 'episode_456');
});

test('recognizes non-list pages only on supported WebNovel hosts', () => {
  for (const [url, kind] of [
    [desktop, 'home'], [`${desktop}/users/123`, 'profile'], [`${desktop}/about`, 'passive'],
    ['https://m.webnovel.com/library', 'library'], ['https://example.com/stories', 'unsupported'],
  ]) assert.equal(classify(url).kind, kind, url);
});
