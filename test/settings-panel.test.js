const assert = require('node:assert/strict');
const test = require('node:test');
const { Element: DomElement, gmStorage, loadSources, pageFixture } = require('./helpers/dom-fixture');

class Element extends DomElement {
  listeners = {};
  hidden = false;

  addEventListener(type, listener) { this.listeners[type] = listener; }
  append(...nodes) {
    nodes.forEach((node) => this.appendChild(typeof node === 'string' ? new Element('#text', { text: node }) : node));
  }
  remove() { super.remove(); this.removed = true; }
  set innerHTML(html) {
    this.content = { firstChild: new Element('svg', { className: html.match(/class="([^"]+)"/)?.[1] }) };
  }
}

function panelDom() {
  const elements = new Map();
  const field = (id) => {
    if (!elements.has(id)) elements.set(id, new Element('input'));
    return elements.get(id);
  };
  const root = new Element('shadow');
  root.getElementById = field;
  for (const view of ['site', 'reader']) {
    const tab = field(`tab-${view}`);
    tab.dataset.view = view;
    tab.className = 'ss-settings-tab';
    root.appendChild(tab);
  }
  const host = new Element('div');
  host.attachShadow = () => root;
  return { root, host, field };
}

async function openPanel(url, stored = {}) {
  const data = { settings: stored };
  const { host, field } = panelDom();
  const html = new Element('html');
  const libraryOpens = [];
  const context = {
    URL,
    location: { href: url },
    document: {
      documentElement: html,
      getElementById: (id) => html.querySelector(`#${id}`),
      querySelector: (selector) => html.querySelector(selector),
      querySelectorAll: (selector) => html.querySelectorAll(selector),
      createElement: (tag) => (tag === 'div' ? host : new Element(tag)),
    },
    StoryShelfPanelAssets: { html: '', css: '' },
    StoryShelfLibrary: { open: () => libraryOpens.push(true) },
    ...gmStorage(data),
  };
  loadSources(context, ['route-gate.js', 'book-state.js', 'storage-adapter.js', 'ui-kit.js', 'settings-panel.js']);
  await context.StoryShelfSettings.open();
  const change = async (id, value) => {
    const element = field(id);
    if (typeof value === 'boolean') element.checked = value;
    else element.value = value;
    await element.listeners.change({ target: element });
  };
  return { data, field, change, host, libraryOpens };
}

test('the browse filter settings button opens the settings panel and closes it again', async () => {
  const page = pageFixture('/stories', { settings: { theme: 'dark' } }, {
    globals: { StoryShelfPanelAssets: { html: '', css: '' } },
  });
  const item = page.body.appendChild(new DomElement('li', { className: 'g_col' }));
  item.appendChild(new DomElement('a', { attributes: { href: '/book/novel_123456' }, text: 'A novel' }));
  const { host, field } = panelDom();
  const create = page.document.createElement;
  await page.load('filter-rules.js', 'list-filter.js', 'filter-bar.js', 'settings-panel.js');
  page.document.createElement = (tag) => tag === 'div' ? host : create(tag);
  const settingsButton = page.document.querySelector('[aria-label="StoryShelf settings"]');
  await page.click(settingsButton);
  assert.equal(page.document.getElementById('storyshelf-settings-host'), host);
  assert.equal(host.classList.contains('ss-dark'), true);
  assert.equal(field('tab-site').getAttribute('aria-selected'), 'true');
  await page.click(settingsButton);
  assert.equal(page.document.getElementById('storyshelf-settings-host'), null);
});

test('a StoryShelf entry sits beside WebNovel’s Library link and stays when StoryShelf is off', async () => {
  const page = pageFixture('/stories', { settings: { theme: 'dark', enabled: false } }, {
    globals: { StoryShelfPanelAssets: { html: '', css: '' } },
  });
  const header = page.body.appendChild(new DomElement('header', { className: 'g_header' }));
  const right = header.appendChild(new DomElement('div', { className: 'fr' }));
  const library = right.appendChild(new DomElement('a', { className: 'g_hd_link fl', attributes: { href: '/library' } }));
  right.appendChild(new DomElement('a', { className: 'g_hd_link fl j_drop_preference' }));
  const { host } = panelDom();
  const create = page.document.createElement;
  await page.load('settings-panel.js');
  await page.navigate('/stories/novel');
  const entry = library.nextElementSibling;
  assert.equal(entry.textContent, 'StoryShelf');
  assert.equal(right.querySelectorAll('.ss-header-settings').length, 1);
  page.document.createElement = (tag) => tag === 'div' ? host : create(tag);
  await page.click(entry);
  assert.equal(page.document.getElementById('storyshelf-settings-host'), host);
  assert.equal(entry.getAttribute('aria-expanded'), 'true');
  await page.click(entry);
  assert.equal(page.document.getElementById('storyshelf-settings-host'), null);
  assert.equal(entry.getAttribute('aria-expanded'), 'false');
});

test('selects Reader on chapters and Site on browse and book pages', async () => {
  for (const [path, active] of [
    ['book/novel_123/chapter-one_456', 'reader'],
    ['stories/novel-fantasy', 'site'],
    ['book/novel_123', 'site'],
  ]) {
    const { field } = await openPanel(`https://www.webnovel.com/${path}`);
    for (const view of ['site', 'reader']) {
      assert.equal(field(`view-${view}`).hidden, view !== active);
      assert.equal(field(`tab-${view}`).attributes['aria-selected'], String(view === active));
    }
  }
});

test('Site switches and theme save their own settings', async () => {
  const { data, change, field } = await openPanel('https://www.webnovel.com/', { cleanup: true, cardGrid: true });
  await change('enabled-toggle', false);
  await change('cleanup-toggle', false);
  await change('wide-layout-toggle', true);
  await change('card-grid-toggle', false);
  const theme = (id) => field('theme-options').querySelectorAll('button').find((button) => button.dataset.theme === id);
  await theme('light').listeners.click();
  assert.equal(data.settings.enabled, false);
  assert.equal(data.settings.cleanup, false);
  assert.equal(data.settings.wideLayout, true);
  assert.equal(data.settings.cardGrid, false);
  assert.equal(data.settings.theme, 'light');
  assert.equal(theme('light').getAttribute('aria-pressed'), 'true');
  assert.equal(theme('dark').getAttribute('aria-pressed'), 'false');
});

test('theme section lists every theme and a named dark theme keeps the panel dark', async () => {
  const { data, field, host } = await openPanel('https://www.webnovel.com/', { theme: 'light' });
  const buttons = field('theme-options').querySelectorAll('button');
  assert.deepEqual(buttons.map((button) => button.dataset.theme), ['dark', 'light', 'catppuccin', 'rose-pine', 'tokyo-night']);
  assert.equal(host.classList.contains('ss-dark'), false);
  await buttons.find((button) => button.dataset.theme === 'rose-pine').listeners.click();
  assert.equal(data.settings.theme, 'rose-pine');
  assert.equal(host.classList.contains('ss-dark'), true);
  assert.equal(host.dataset.ssTheme, 'rose-pine');
});

test('Unblock removes only the chosen author and keeps authors added after opening', async () => {
  const authors = [{ id: '1', name: 'First writer' }, { id: '2', name: 'Second writer' }];
  const { data, field } = await openPanel('https://www.webnovel.com/', { blockedAuthors: authors });
  const rows = field('blocked-authors').querySelectorAll('li');
  assert.match(rows[0].textContent, /First writer/);
  const newAuthor = { id: '3', name: 'Third writer' };
  data.settings.blockedAuthors = [...authors, newAuthor];
  const unblock = rows[0].querySelector('button');
  assert.equal(unblock.getAttribute('aria-label'), 'Unblock First writer');
  await unblock.listeners.click();
  assert.deepEqual(Array.from(data.settings.blockedAuthors), [authors[1], newAuthor]);
  assert.doesNotMatch(field('blocked-authors').textContent, /First writer/);
  assert.match(field('blocked-authors').textContent, /Third writer/);
});

test('Reader switches save Justify text and Hide comment markers independently', async () => {
  const { data, change, field } = await openPanel('https://www.webnovel.com/book/novel_123/chapter-one_456', { readerHideComments: true });
  assert.equal(field('reader-hide-comments-toggle').checked, true);
  await change('reader-justify-toggle', true);
  await change('reader-hide-comments-toggle', false);
  assert.equal(data.settings.readerJustify, true);
  assert.equal(data.settings.readerHideComments, false);
});

test('reader numbers clamp to their range and empty means site default', async () => {
  const { data, change, field } = await openPanel('https://www.webnovel.com/book/novel_123/chapter-one_456');
  await change('reader-width', '9000');
  await change('reader-font-size', '4');
  await change('reader-line-height', '');
  assert.equal(data.settings.readerWidth, 3000);
  assert.equal(data.settings.readerFontSize, 10);
  assert.equal(data.settings.readerLineHeight, 0);
  assert.equal(field('reader-line-height').value, '');
});

test('saving a reader preference preserves filter changes made after the panel opened', async () => {
  const { data, change } = await openPanel('https://www.webnovel.com/stories/novel-fantasy');
  data.settings = { includedTags: ['fantasy'], minRating: 4 };
  await change('reader-width', '1000');
  assert.equal(data.settings.readerWidth, 1000);
  assert.deepEqual(data.settings.includedTags, ['fantasy']);
  assert.equal(data.settings.minRating, 4);
});

test('color default buttons clear the saved color', async () => {
  const { data, change, field } = await openPanel('https://www.webnovel.com/book/novel_123/chapter-one_456');
  await change('reader-background', '#101010');
  assert.equal(data.settings.readerBackground, '#101010');
  assert.equal(field('reader-background-reset').disabled, false);
  await field('reader-background-reset').listeners.click();
  assert.equal(data.settings.readerBackground, '');
  assert.equal(field('reader-background-reset').disabled, true);
});

test('opening the library closes the panel first', async () => {
  const { field, host, libraryOpens } = await openPanel('https://www.webnovel.com/');
  field('open-library').listeners.click();
  assert.equal(host.removed, true);
  assert.equal(libraryOpens.length, 1);
});
