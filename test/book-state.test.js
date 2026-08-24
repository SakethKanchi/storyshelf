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
});

test('normalizes legacy marks and merges slug/id duplicates', () => {
  const state = loadState();
  const result = state.normalizeBooks({
    Shadow_123456789: { title: 'Shadow Novel', mark: 'like', chapter: 4 },
    '123456789': { title: 'Shadow Novel: Webnovel', cover: 'cover.jpg', chapter: 9 },
    Other_987654321: 'block',
  });
  assert.equal(result.books['123456789'].mark, 'like');
  assert.equal(result.books['123456789'].chapter, 9);
  assert.equal(result.books['123456789'].cover, 'cover.jpg');
  assert.equal(result.books['987654321'].mark, 'block');
  assert.equal(result.dirty, true);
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

test('normalizeBook strips mark chrome from titles', () => {
  const state = loadState();
  assert.equal(state.normalizeBook({ title: '👍 Shadow Novel 🚫 - Webnovel' }).title, 'Shadow Novel');
});
