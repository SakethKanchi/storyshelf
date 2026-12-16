const assert = require('node:assert/strict');
const test = require('node:test');
const { gmStorage, loadSources } = require('./helpers/dom-fixture');

function loadReader() {
  const nodes = new Map();
  let runtimeListener = null;
  const document = {
    getElementById: (id) => nodes.get(id) || null,
    createElement: () => ({ id: '', textContent: '', remove() { nodes.delete(this.id); } }),
    documentElement: { appendChild: (node) => nodes.set(node.id, node) },
    fonts: { add() {}, delete() {} },
    querySelectorAll: () => [],
  };
  const context = {
    URL, document,
    location: new URL('https://www.webnovel.com/book/example_12345/456'),
    WebnovelExtensionOnRuntime(listener) { runtimeListener = listener; },
    ...gmStorage({}),
  };
  context.WebnovelExtensionAddStyle = (id, textContent) => {
    const node = document.createElement('style');
    Object.assign(node, { id, textContent });
    document.documentElement.appendChild(node);
  };
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'reader-style.js']);
  const style = () => nodes.get('storyshelf-reader-style') || null;
  return { reader: context.StoryShelfReader, emit: (runtime) => runtimeListener(runtime), style, location: context.location };
}

test('reader css applies width, size, spacing, colors, and the custom font', () => {
  const { reader } = loadReader();
  const css = reader.readerCss({
    readerWidth: 1100,
    readerFontSize: 21,
    readerLineHeight: 2.1,
    readerTextColor: '#e0dccc',
    readerBackground: '#1b1b1f',
  }, true);
  assert.match(css, /\.cha-page\{max-width:1100px!important\}/);
  assert.match(css, /\.cha-words\{font-size:21px!important\}/);
  assert.match(css, /\.cha-words\{line-height:2\.1!important\}/);
  assert.match(css, /color:#e0dccc!important/);
  assert.match(css, /background:#1b1b1f!important/);
  assert.match(css, /font-family:"StoryShelf Reader",serif!important/);
});

test('a custom reader width never lets a paragraph pass WebNovel’s 1500px anti-OCR limit', () => {
  const { reader } = loadReader();
  assert.match(reader.readerCss({ readerWidth: 3000 }, false), /\.cha-paragraph\{box-sizing:border-box!important;max-width:1500px!important\}/);
});

test('the custom font falls back to each chapter’s WebNovel font for characters it lacks', () => {
  const { reader } = loadReader();
  const css = reader.readerCss({}, true, ['456', '789']);
  assert.match(css, /\.cha-words\._font_456,\.cha-words\._font_456 p\{font-family:"StoryShelf Reader",Genuine_456,serif!important\}/);
  assert.match(css, /\.cha-words\._font_789 p\{font-family:"StoryShelf Reader",Genuine_789,serif!important\}/);
  assert.doesNotMatch(reader.readerCss({}, false, ['456']), /Genuine/);
});

test('reader width makes room for paragraph comments only on wide viewports', () => {
  const { reader } = loadReader();
  const css = reader.readerCss({ readerWidth: 1100 }, false);
  assert.match(css, /@media\s*\(min-width:\s*1301px\)\s*\{[^]*\._sd_on \.cha-page\s*\{\s*max-width:\s*min\(1100px,\s*calc\(100vw - 520px\)\)!important/);
  assert.match(css, /body \.cha-modal\s*\{\s*margin-left:\s*calc\(min\(1100px,\s*100vw - 520px\) \/ 2 - 199px\)!important/);
  assert.doesNotMatch(reader.readerCss({ readerFontSize: 20 }, false), /_sd_on|cha-modal/);
});

test('reader css leaves site styles alone with default or unsafe settings', () => {
  const { reader } = loadReader();
  assert.equal(reader.readerCss({ readerWidth: 0, readerTextColor: '', readerFont: null }, false), '');
  assert.equal(reader.readerCss({ readerTextColor: 'red}body{display:none', readerBackground: 'url(x)' }, false), '');
});

test('reader style exists only on chapter pages', async () => {
  const { emit, style } = loadReader();
  const settings = { readerWidth: 900, readerFont: null };
  await emit({ route: { kind: 'chapter' }, settings });
  assert.match(style().textContent, /max-width:900px/);
  await emit({ route: { kind: 'list', page: 'stories' }, settings });
  assert.equal(style(), null);
});

test('comic chapters do not use novel reader colors or fonts', async () => {
  const { emit, style, location } = loadReader();
  location.pathname = '/comic/example_12345/456';
  await emit({ route: { kind: 'chapter' }, settings: { readerBackground: '#123456' } });
  assert.equal(style(), null);
});
