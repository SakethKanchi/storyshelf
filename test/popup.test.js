const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Element {
  constructor(id = '', options = {}) {
    this.id = id;
    this.dataset = options.dataset || {};
    this.className = options.className || '';
    this.children = [];
    this.checked = false;
    this.hidden = false;
    this.value = '';
    this.textContent = '';
    this.listeners = {};
    this.classList = {
      toggle: (name, value) => {
        const classes = new Set(this.className.split(/\s+/).filter(Boolean));
        if (value) classes.add(name);
        else classes.delete(name);
        this.className = [...classes].join(' ');
      },
    };
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  append(child) {
    this.children.push(child);
  }

  replaceChildren(...children) {
    this.children = children;
  }

  setAttribute() {}
}

function loadPopup(tab, open = null, sendMessage = null) {
  const ids = [
    'enabled-toggle', 'state-label', 'state-copy', 'status-text', 'status-dot', 'filter-count',
    'filters-enabled', 'min-rating', 'min-chapters', 'min-stones', 'sort-mode', 'show-unrated',
    'show-blocked', 'hide-library-books', 'exclude-tag-input', 'include-tag-input', 'exclude-tags',
    'include-tags', 'add-exclude-tag', 'add-include-tag', 'open-library', 'open-browse', 'reset-filters',
  ];
  const elements = new Map(ids.map((id) => [id, new Element(id)]));
  const viewTabs = [
    new Element('tab-desk', { className: 'view-tab is-active', dataset: { view: 'desk' } }),
    new Element('tab-filters', { className: 'view-tab', dataset: { view: 'filters' } }),
  ];
  const views = [
    new Element('view-desk', { className: 'view is-active' }),
    new Element('view-filters', { className: 'view' }),
  ];
  views[1].hidden = true;
  elements.set('tab-desk', viewTabs[0]);
  elements.set('tab-filters', viewTabs[1]);
  elements.set('view-desk', views[0]);
  elements.set('view-filters', views[1]);
  const document = {
    getElementById(id) { return elements.get(id) || null; },
    querySelectorAll(selector) {
      if (selector === '.view-tab') return viewTabs;
      if (selector === '.view') return views;
      return [];
    },
    createElement() { return new Element(); },
  };
  const context = {
    document,
    browser: {
      tabs: { query: async () => [tab] },
      runtime: {
        getURL: (file) => `moz-extension://test/${file}`,
        sendMessage,
      },
    },
    open,
    WebnovelExtensionStorage: { async getSettings() { return {}; }, async set() { return true; } },
    Promise,
    URL,
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'popup.js'), 'utf8'), context);
  return { viewTabs, views, libraryButton: elements.get('open-library') };
}

test('opens the filters view when the active tab is Webnovel', async () => {
  const { viewTabs, views } = loadPopup({ url: 'https://www.webnovel.com/tags/fantasy' });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.match(viewTabs[1].className, /is-active/);
  assert.equal(views[1].hidden, false);
  assert.equal(views[0].hidden, true);
});

test('keeps the desk view for non-Webnovel tabs', async () => {
  const { viewTabs, views } = loadPopup({ url: 'https://example.com/' });
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.match(viewTabs[0].className, /is-active/);
  assert.doesNotMatch(viewTabs[1].className, /is-active/);
  assert.equal(views[0].hidden, false);
  assert.equal(views[1].hidden, true);
});

test('opens the extension library when the tabs API is unavailable', () => {
  let opened = null;
  const { libraryButton } = loadPopup({ url: 'https://example.com/' }, (url) => {
    opened = url;
  });
  libraryButton.listeners.click();
  assert.equal(opened, 'moz-extension://test/src/library.html');
});

test('routes library opening through the extension background', async () => {
  const messages = [];
  const { libraryButton } = loadPopup({ url: 'https://example.com/' }, null, async (message) => {
    messages.push(message);
  });
  libraryButton.listeners.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, 'open-library');
});
