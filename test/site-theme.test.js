const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, pageFixture } = require('./helpers/dom-fixture');

test('applies saved theme and layout settings and inserts styles before DOMContentLoaded', async () => {
  const page = pageFixture('/stories', { settings: { wideLayout: true } });
  const { document } = page;
  const root = document.documentElement;
  document.readyState = 'loading';
  document.body = null;
  page.body.remove();
  const loaded = page.load('site-theme.js');

  for (const name of ['ss-dark', 'ss-cleanup', 'ss-wide', 'ss-grid']) assert.ok(root.classList.contains(name), name);
  for (const id of ['storyshelf-ui-kit', 'storyshelf-site-theme']) assert.ok(document.getElementById(id), id);
  const lock = document.querySelector('meta[name="darkreader-lock"]');
  assert.ok(lock);
  document.head = root.appendChild(new Element('head'));
  document.body = root.appendChild(page.body);
  document.dispatchEvent(new Event('DOMContentLoaded'));
  await loaded;
  assert.equal(document.head.querySelector('meta[name="darkreader-lock"]'), lock);
});

test('dark theme follows the theme setting and turns off when paused', async () => {
  const page = pageFixture('/');
  const root = page.document.documentElement;
  await page.load('site-theme.js');
  const hasLock = () => !!page.document.querySelector('meta[name="darkreader-lock"]');
  assert.equal(root.classList.contains('ss-dark'), true);
  assert.equal(hasLock(), true);
  await page.settings({ theme: 'light' });
  assert.equal(root.classList.contains('ss-dark'), false);
  assert.equal(hasLock(), false);
  await page.settings({ theme: 'dark' });
  assert.equal(root.classList.contains('ss-dark'), true);
  assert.equal(hasLock(), true);
  await page.settings({ enabled: false });
  assert.equal(root.classList.contains('ss-dark'), false);
  assert.equal(hasLock(), false);
});

test('cleanup clears consent locks without removing unrelated modal state', async () => {
  const page = pageFixture('/', { settings: { cleanup: false } });
  const root = page.document.documentElement;
  root.className = 'didomi-popup-open';
  page.body.className = 'didomi-no-scroll popup-open';
  await page.load('site-theme.js');
  assert.equal(root.classList.contains('ss-cleanup'), false);
  assert.equal(root.classList.contains('didomi-popup-open'), true);

  await page.settings({ cleanup: true });
  assert.equal(root.classList.contains('ss-cleanup'), true);
  assert.equal(root.classList.contains('didomi-popup-open'), false);
  assert.equal(page.body.className, 'popup-open');
  await page.settings({ cleanup: false });
  assert.equal(root.classList.contains('ss-cleanup'), false);
});

test('wide layout is site-wide and the grid is confined to supported list pages', async () => {
  const page = pageFixture('/stories', { settings: { wideLayout: true } });
  const root = page.document.documentElement;
  await page.load('site-theme.js');
  assert.equal(root.classList.contains('ss-wide'), true);
  assert.equal(root.classList.contains('ss-grid'), true);
  await page.settings({ cardGrid: false });
  assert.equal(root.classList.contains('ss-grid'), false);
  await page.settings({ cardGrid: true });
  assert.equal(root.classList.contains('ss-grid'), true);
  await page.navigate('/ranking/hot');
  assert.equal(root.classList.contains('ss-grid'), false);
  assert.equal(root.classList.contains('ss-wide'), true);
  await page.navigate('/tags/action-novel');
  assert.equal(root.classList.contains('ss-grid'), true);
  await page.settings({ wideLayout: false });
  assert.equal(root.classList.contains('ss-wide'), false);
});

test("dark themes keep WebNovel's reader color class off and give it back when StoryShelf goes light", async () => {
  const page = pageFixture('/book/novel_123/chapter-one_456');
  const root = page.document.documentElement;
  root.className = '_color2';
  await page.load('site-theme.js');
  assert.equal(root.classList.contains('_color2'), false);
  assert.equal(root.classList.contains('ss-dark'), true);
  root.classList.add('_color3');
  page.domPass([]);
  assert.equal(root.classList.contains('_color3'), false);
  await page.settings({ theme: 'light' });
  assert.equal(root.classList.contains('_color3'), true);
  await page.settings({ theme: 'catppuccin' });
  assert.equal(root.classList.contains('_color3'), false);
  await page.settings({ enabled: false });
  assert.equal(root.classList.contains('_color3'), true);
});

test('named themes stay dark and tag the page so their palette applies', async () => {
  const page = pageFixture('/', { settings: { theme: 'tokyo-night' } });
  const root = page.document.documentElement;
  await page.load('site-theme.js');
  assert.equal(root.classList.contains('ss-dark'), true);
  assert.equal(root.dataset.ssTheme, 'tokyo-night');
  assert.match(page.document.getElementById('storyshelf-ui-kit').textContent, /html\.ss-dark\[data-ss-theme="tokyo-night"\][^{]*\{--ss-bg:#1a1b26/);
  await page.settings({ theme: 'light' });
  assert.equal(root.classList.contains('ss-dark'), false);
  await page.settings({ enabled: false });
  assert.equal(root.dataset.ssTheme, undefined);
});

test('browse and library cards per row are separate and clear when unset or paused', async () => {
  const page = pageFixture('/stories', { settings: { browseColumns: 6, libraryColumns: 4 } });
  const root = page.document.documentElement;
  await page.load('site-theme.js');
  assert.equal(root.dataset.ssCols, '6');
  assert.equal(root.dataset.ssLibCols, '4');
  await page.settings({ enabled: false });
  assert.equal(root.dataset.ssCols, undefined);
  assert.equal(root.dataset.ssLibCols, undefined);
  await page.settings({ enabled: true, browseColumns: 0, libraryColumns: 4 });
  assert.equal(root.dataset.ssCols, undefined);
  assert.equal(root.dataset.ssLibCols, '4');
});
