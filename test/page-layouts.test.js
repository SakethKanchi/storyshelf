const assert = require('node:assert/strict');
const test = require('node:test');
const { loadSource } = require('./helpers/dom-fixture');

function loadLayouts() {
  const context = { globalThis: {} };
  loadSource(context, 'page-layouts.js');
  return context.globalThis.WebnovelExtensionPageLayouts;
}

test('returns a page-owned card contract for each supported list page', () => {
  const layouts = loadLayouts();
  for (const page of ['stories', 'tags', 'ranking', 'search', 'genre', 'category', 'library-list']) {
    const adapter = layouts.forRoute({ kind: 'list', page });
    assert.ok(adapter.cardSelectors.length > 0);
  }
  assert.ok(layouts.forRoute({ kind: 'list', page: 'stories' }).cardSelectors.includes('.g_col'));
  assert.ok(layouts.forRoute({ kind: 'list', page: 'tags' }).cardSelectors.includes('.g_col'));
  for (const page of ['ranking', 'search', 'genre', 'category', 'library-list']) {
    assert.ok(layouts.forRoute({ kind: 'list', page }).cardSelectors.includes('.g_col'));
  }

});
test('ranking adapter owns native g_col result cards', () => {
  const layouts = loadLayouts();
  assert.ok(layouts.forRoute({ kind: 'list', page: 'ranking' }).cardSelectors.includes('.g_col'));
});
