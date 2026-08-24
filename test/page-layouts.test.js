const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function loadLayouts() {
  const context = { globalThis: {} };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'page-layouts.js'), 'utf8'),
    context
  );
  return context.globalThis.WebnovelExtensionPageLayouts;
}

test('returns a page-owned card contract for each supported list page', () => {
  const layouts = loadLayouts();
  for (const page of ['stories', 'tags', 'ranking', 'search', 'genre', 'category', 'library-list']) {
    const adapter = layouts.forRoute({ kind: 'list', page });
    assert.equal(adapter.page, page);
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
