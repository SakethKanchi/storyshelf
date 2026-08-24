const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

function loadFollow(html) {
  const context = {
    document: { querySelector() { return null; }, dispatchEvent() {} },
    CustomEvent: class {},
    fetch: async () => ({ ok: true, text: async () => html }),
    setTimeout,
    WebnovelBookState: {},
    WebnovelExtensionStorage: { async getBooks() { return {}; }, async setBooks() {} },
    WebnovelExtensionRuntime: { route: { kind: 'library' } },
    WebnovelExtensionOnRuntime(listener) { listener(context.WebnovelExtensionRuntime); return () => {}; },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'follow-refresh.js'), 'utf8'),
    context
  );
  return context.globalThis.WebnovelExtensionFollowRefresh;
}

test('extracts protocol-relative cover URLs and titles from book metadata', async () => {
  const follow = loadFollow('<meta property="og:title" content="Shadow &amp; Flame"><meta property="og:image" content="//book-pic.webnovel.com/bookcover/123456789.jpg">');
  const meta = await follow.fetchBookMeta('123456789');
  assert.equal(meta.cover, '//book-pic.webnovel.com/bookcover/123456789.jpg');
  assert.equal(meta.title, 'Shadow & Flame');
});

test('extracts comma-formatted available chapter totals', async () => {
  const follow = loadFollow('<strong><span>1,224 Chapters</span></strong>');
  const meta = await follow.fetchBookMeta('123456789');
  assert.equal(meta.totalChapters, 1224);
});
