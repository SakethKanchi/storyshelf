const assert = require('node:assert/strict');
const test = require('node:test');
const { loadSource } = require('./helpers/dom-fixture');

function loadState() {
  const context = { globalThis: {} };
  loadSource(context, 'book-state.js');
  return context.globalThis.WebnovelBookState;
}

test('canonicalizes Webnovel slug ids without changing opaque ids', () => {
  const state = loadState();
  assert.equal(state.canonicalBookId('/book/Shadow_123456789/chapter_1'), '123456789');
  assert.equal(state.canonicalBookId('123456789'), '123456789');
  assert.equal(state.canonicalBookId('custom-slug'), 'custom-slug');
  assert.equal(state.canonicalBookId('%2Fbook%2FShadow_0012345%2Fchapter_1'), '0012345');
  assert.equal(state.canonicalBookId('unescaped%slug'), 'unescaped%slug');
  assert.equal(state.canonicalBookId('/book/#'), null);
});

test('normalizes legacy marks and merges slug/id duplicates', () => {
  const state = loadState();
  const result = state.normalizeBooks({
    Shadow_123456789: { title: 'Shadow Novel', author: '  Author name ', mark: 'like', chapter: 4 },
    '123456789': { title: 'Shadow Novel: Webnovel', cover: 'cover.jpg', chapter: 9 },
    Other_987654321: 'block',
  });
  assert.equal(result.books['123456789'].mark, 'like');
  assert.equal(result.books['123456789'].author, 'Author name');
  assert.equal(result.books['123456789'].chapter, 9);
  assert.equal(result.books['123456789'].cover, 'cover.jpg');
  assert.equal(result.books['987654321'].mark, 'block');
  assert.equal(result.dirty, true);
});

test('native membership and read-later saves keep otherwise untracked books', () => {
  const state = loadState();
  assert.equal(state.isWanted(state.normalizeBook({ inLibrary: true })), true);
  assert.equal(state.isWanted(state.normalizeBook({ readLater: true })), true);
  assert.equal(state.isWanted(state.normalizeBook({ inLibrary: false, readLater: false })), false);
  const { books } = state.normalizeBooks({
    Bookmark_123456: { readLater: true },
    123456: { inLibrary: true },
  });
  assert.equal(books['123456'].readLater, true);
  assert.equal(books['123456'].inLibrary, true);
});

test('a saved comic can only keep a same-site comic path', () => {
  const state = loadState();
  assert.equal(state.normalizeBook({ comicPath: '/comic/moonlit-road_700001' }).comicPath, '/comic/moonlit-road_700001');
  assert.equal(state.normalizeBook({ comicPath: '//elsewhere.example/comic/700001' }).comicPath, undefined);
  assert.equal(state.normalizeBook({ comicPath: '/comic/\\../700001' }).comicPath, undefined);
});

test('applyMark seeds board defaults and toggles the same mark off', () => {
  const state = loadState();
  const liked = state.applyMark({ title: 'A book' }, 'like', 1000);
  assert.equal(liked.mark, 'like');
  assert.equal(liked.boardCol, 'queue');
  assert.equal(liked.boardOrder, 1000);
  assert.equal(liked.sortOrder, 1000);
  assert.equal(state.applyMark(liked, 'like', 1100), null);
});

test('cleans title chrome and decodes entities without dropping literal text', () => {
  const state = loadState();
  assert.equal(state.normalizeBook({ title: '👍 Shadow Novel 🚫 - Webnovel' }).title, 'Shadow Novel');
  assert.equal(state.cleanBookTitle('  &amp;quot;Chapter&#32;&#x31;&quot;  '), '"Chapter 1"');
  assert.equal(state.cleanBookTitle('Quest &#99999999;'), 'Quest &#99999999;');
});
