const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function loadRouteGate() {
  const context = { globalThis: {}, URL };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'route-gate.js'), 'utf8'),
    context
  );
  return {
    classify(url) {
      return JSON.parse(JSON.stringify(context.globalThis.WebnovelExtensionRoute.classify(url)));
    },
  };
}

test('classifies expensive list work separately from passive routes', () => {
  const route = loadRouteGate();

  assert.deepEqual(route.classify('https://www.webnovel.com/stories/novel-fantasy'), {
    kind: 'list',
    page: 'stories',
    runListWork: true,
  });
  assert.deepEqual(route.classify('https://m.webnovel.com/library'), {
    kind: 'library',
    runListWork: false,
  });
  assert.deepEqual(route.classify('https://www.webnovel.com/book/story_123456789/chapter_987'), {
    kind: 'chapter',
    runListWork: false,
    rawBookId: 'story_123456789',
    chapterSegment: 'chapter_987',
  });

});
test('identifies each list page for page-specific adapters', () => {
  const route = loadRouteGate();
  assert.equal(route.classify('https://www.webnovel.com/tags/fantasy').page, 'tags');
  assert.equal(route.classify('https://www.webnovel.com/ranking').page, 'ranking');
  assert.equal(route.classify('https://www.webnovel.com/search?keyword=magic').page, 'search');
  assert.equal(route.classify('https://www.webnovel.com/genre/fantasy').page, 'genre');
});

test('keeps book detail tabs out of chapter progress tracking', () => {
  const route = loadRouteGate();
  assert.deepEqual(route.classify('https://www.webnovel.com/book/Shadow_123456789/reviews'), {
    kind: 'book',
    runListWork: false,
    rawBookId: 'Shadow_123456789',
    chapterSegment: null,
  });
  assert.deepEqual(route.classify('https://www.webnovel.com/book/Shadow_123456789/chapter_1'), {
    kind: 'chapter',
    runListWork: false,
    rawBookId: 'Shadow_123456789',
    chapterSegment: 'chapter_1',
  });
});
test('ignores unrelated hosts before any page work', () => {
  const route = loadRouteGate();
  assert.deepEqual(route.classify('https://example.com/stories/novel-fantasy'), {
    kind: 'unsupported',
    runListWork: false,
  });
});
