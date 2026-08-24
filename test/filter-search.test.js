const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Element {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.className = options.className || '';
    this.attributes = { ...(options.attributes || {}) };
    this.style = { display: options.display || '' };
    this.dataset = {};
    this.children = [];
    this.parentElement = null;
    this.ownText = options.text || '';
    this.width = 260;
    this.height = 180;
  }
  appendChild(child) { if (child.parentElement) child.parentElement.children = child.parentElement.children.filter((item) => item !== child); child.parentElement = this; this.children.push(child); return child; }
  set textContent(value) { this.ownText = String(value); this.children = []; }
  get textContent() { return this.ownText + this.children.map((child) => child.textContent).join(''); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  matches(selector) {
    const simple = selector.trim();
    if (simple === 'a[href*="/book/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    if (simple === 'a[href*="/tags/"]' || simple === 'a[href*="/tag/"]') return this.tagName === 'A' && /\/tags?\//i.test(this.getAttribute('href') || '');
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple === 'li') return this.tagName === 'LI';
    if (simple.includes('[class*="title"]')) return this.className.includes('title');
    if (simple.includes('[class*="search"]')) return this.className.includes('search');
    if (simple.includes('[class*="book"]')) return this.className.includes('book');
    if (simple.includes('[class*="tag"]')) return this.className.includes('tag');
    if (simple === '[data-report-dt="cbid"]') return this.getAttribute('data-report-dt') === 'cbid';
    return false;
  }
  querySelectorAll(selector) {
    const selectors = selector.split(',').map((part) => part.trim());
    const result = [];
    const visit = (node) => { if (selectors.some((part) => node.matches(part))) result.push(node); node.children.forEach(visit); };
    this.children.forEach(visit);
    return result;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) { let node = this; while (node) { if (selector.split(',').some((part) => node.matches(part.trim()))) return node; node = node.parentElement; } return null; }
  getBoundingClientRect() { return { width: this.width, height: this.height }; }
}

function loadSearch(settings) {
  const body = new Element('body');
  const list = new Element('section', { className: 'search-results' });
  const cards = [];
  let runtimeListener = null;
  const add = (title, chapters, rating, tags) => {
    const shell = new Element('li', { className: 'search-shell', display: 'grid' });
    const card = new Element('div', { className: 'g_col search-book' });
    card.appendChild(new Element('a', { attributes: { href: `/book/${title}_31000${cards.length + 1}` } }));
    card.appendChild(new Element('h3', { text: title }));
    tags.forEach((tag) => card.appendChild(new Element('a', { attributes: { href: `/tags/${tag}` }, text: tag })));
    card.appendChild(new Element('span', { text: ` Rating: ${rating} · Total Chapters: ${chapters} · Power Stones: ${chapters * 10}` }));
    shell.appendChild(card); list.appendChild(shell); cards.push({ shell, card });
  };
  add('Gamma', 90, '3.8', ['fantasy']);
  add('Alpha', 240, '4.7', ['fantasy', 'magic']);
  add('Beta', 40, '4.9', ['harem']);
  body.appendChild(list);
  const data = { books: {}, settings: { ...settings } };
  const document = { body, documentElement: new Element('html'), querySelectorAll: (selector) => body.querySelectorAll(selector), createElement: (tag) => new Element(tag), addEventListener() {}, dispatchEvent() {} };
  const context = { document, location: { pathname: '/search?keyword=fantasy' }, setTimeout, requestIdleCallback: (callback) => callback(), MutationObserver: class { observe() {} disconnect() {} }, CustomEvent: class {}, browser: { storage: { local: { async get(key) { return { [key]: data[key] }; }, async set(values) { Object.assign(data, values); } } } }, WebnovelExtensionRuntime: { route: { kind: 'list', page: 'search' }, settings }, WebnovelExtensionOnRuntime(listener) { runtimeListener = listener; listener(context.WebnovelExtensionRuntime); }, globalThis: null };
  context.globalThis = context;
  for (const file of ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context);
  return { cards, list, context, runtimeListener };
}

test('search route discovers g_col cards and applies thresholds and tags', () => {
  const { cards, context } = loadSearch({ enabled: true, filtersEnabled: true, minRating: 4, minChapters: 100, excludedTags: ['harem'], includedTags: ['fantasy'], showUnrated: false, sortMode: '' });
  assert.equal(context.WebnovelExtensionRuntime.route.page, 'search');
  assert.ok(context.WebnovelExtensionPageLayouts.forRoute({ kind: 'list', page: 'search' }).cardSelectors.includes('.g_col'));
  assert.equal(cards[0].shell.style.display, 'none');
  assert.equal(cards[1].shell.style.display, 'grid');
  assert.equal(cards[2].shell.style.display, 'none');
});

test('search route sorts result shells and restores hidden cards', () => {
  const { cards, list, runtimeListener } = loadSearch({ enabled: true, filtersEnabled: true, showUnrated: true, sortMode: 'title' });
  assert.deepEqual(list.children.map((shell) => shell.querySelector('h3').textContent), ['Alpha', 'Beta', 'Gamma']);
  runtimeListener({ route: { kind: 'list', page: 'search' }, settings: { enabled: true, filtersEnabled: false, sortMode: '' } });
  cards.forEach(({ shell }) => assert.equal(shell.style.display, 'grid'));
});
