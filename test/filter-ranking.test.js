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
    this.parentElement = null;
    this.children = [];
    this.ownText = options.text || '';
    this.width = options.width || 260;
    this.height = options.height || 180;
  }

  appendChild(child) {
    if (child.parentElement) {
      child.parentElement.children = child.parentElement.children.filter((item) => item !== child);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  get textContent() {
    return this.ownText + this.children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this.ownText = String(value);
    this.children = [];
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  matches(selector) {
    const simple = selector.trim();
    if (simple === '*') return true;
    if (simple === 'a[href*="/book/"]') {
      return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    }
    if (simple === 'a[href*="/tags/"]' || simple === 'a[href*="/tag/"]') {
      return this.tagName === 'A' && /\/tags?\//i.test(this.getAttribute('href') || '');
    }
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === 'li') return this.tagName === 'LI';
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple === '.g_tags') return this.className.split(/\s+/).includes('g_tags');
    if (simple.includes('[class*="title"]')) return this.className.toLowerCase().includes('title');
    if (simple.includes('[class*="ranking"]')) return this.className.toLowerCase().includes('ranking');
    if (simple.includes('[class*="book"]')) return this.className.toLowerCase().includes('book');
    if (simple.includes('[class*="tag"]')) return this.className.toLowerCase().includes('tag');
    if (simple === '.g_book_item') return this.className.split(/\s+/).includes('g_book_item');
    if (simple === 'ul' || simple === 'ol') return this.tagName === simple.toUpperCase();
    if (simple === '[data-report-dt="cbid"]') return this.getAttribute('data-report-dt') === 'cbid';
    return false;
  }

  querySelectorAll(selector) {
    const selectors = selector.split(',').map((part) => part.trim());
    const matches = [];
    const visit = (element) => {
      if (selectors.some((part) => {
        const descendant = part.match(/^(.*)\s+([a-z][a-z0-9-]*)$/i);
        if (descendant) return element.matches(descendant[2]) && element.parentElement && element.parentElement.matches(descendant[1]);
        return element.matches(part);
      })) matches.push(element);
      element.children.forEach(visit);
    };
    this.children.forEach(visit);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    const selectors = selector.split(',').map((part) => part.trim());
    let element = this;
    while (element) {
      if (selectors.some((part) => element.matches(part))) return element;
      element = element.parentElement;
    }
    return null;
  }

  getBoundingClientRect() {
    return { width: this.width, height: this.height };
  }
}

function loadRanking(settings) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'ranking-list' });
  const runtimeListeners = [];
  const makeCard = ({ id, title, rating, chapters, stones, tags }) => {
    const shell = new Element('li', { className: 'ranking-row', display: 'grid' });
    const card = new Element('div', { className: 'g_col ranking-book' });
    const bookHref = `/book/${title}_${id}`;
    card.appendChild(new Element('a', { attributes: { href: bookHref } }));
    card.appendChild(new Element('a', { attributes: { href: bookHref }, text: `${title} cover` }));
    card.appendChild(new Element('h3', { text: title }));
    const tagContainer = new Element('div', { className: 'g_tags' });
    tags.forEach((tag) => tagContainer.appendChild(new Element('a', {
      attributes: { href: `/tags/${tag}` },
      text: tag,
    })));
    card.appendChild(tagContainer);
    card.appendChild(new Element('span', { className: 'ranking-rating', text: ` Rating: ${rating}` }));
    card.appendChild(new Element('span', { className: 'ranking-chapters', text: ` Total Chapters: ${chapters}` }));
    card.appendChild(new Element('span', { className: 'ranking-stones', text: ` Power Stones: ${stones.toLocaleString('en-US')}` }));
    shell.appendChild(card);
    list.appendChild(shell);
    return { shell, card };
  };

  const fixtures = [
    makeCard({ id: '210001', title: 'Gamma', rating: '4.2', chapters: 145, stones: 800, tags: ['fantasy', 'magic'] }),
    makeCard({ id: '210002', title: 'Alpha', rating: '4.8', chapters: 310, stones: 2500, tags: ['magic'] }),
    makeCard({ id: '210003', title: 'Beta', rating: '3.1', chapters: 95, stones: 400, tags: ['harem'] }),
  ];
  body.appendChild(list);

  const data = { books: {}, settings: { ...settings } };
  const document = {
    body,
    documentElement: new Element('html'),
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
    createElement(tagName) { return new Element(tagName); },
    addEventListener() {},
    dispatchEvent() {},
  };
  const context = {
    document,
    location: { pathname: '/ranking' },
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: { route: { kind: 'list', page: 'ranking' }, settings },
    WebnovelExtensionOnRuntime(listener) {
      runtimeListeners.push(listener);
      listener(context.WebnovelExtensionRuntime);
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  for (const file of ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context);
  }
  assert.equal(context.WebnovelExtensionRuntime.route.page, 'ranking');
  return { context, list, fixtures, runtimeListeners, data };
}

test('discovers native ranking .g_col cards and applies explicit metric thresholds', () => {
  const { fixtures, context } = loadRanking({
    enabled: true,
    filtersEnabled: true,
    minRating: 4,
    minChapters: 100,
    minStones: 700,
    showUnrated: false,
    sortMode: '',
  });

  assert.equal(fixtures[0].card.className, 'g_col ranking-book');
  assert.ok(context.WebnovelExtensionPageLayouts.forRoute({ kind: 'list', page: 'ranking' }).cardSelectors.includes('section.g_hr'));
  assert.equal(fixtures[0].card.querySelectorAll('a[href*="/book/"]').length, 2);
  assert.equal(fixtures[0].shell.style.display, 'grid');
  assert.equal(fixtures[1].shell.style.display, 'grid');
  assert.equal(fixtures[2].shell.style.display, 'none');
});

test('filters ranking cards by native tag links and restores hidden shells', () => {
  const { fixtures, runtimeListeners } = loadRanking({
    enabled: true,
    filtersEnabled: true,
    excludedTags: ['harem'],
    includedTags: ['magic'],
    showUnrated: true,
    sortMode: '',
  });

  assert.equal(fixtures[0].shell.style.display, 'grid');
  assert.equal(fixtures[1].shell.style.display, 'grid');
  assert.equal(fixtures[2].shell.style.display, 'none');

  runtimeListeners[0]({
    route: { kind: 'list', page: 'ranking' },
    settings: { enabled: true, filtersEnabled: false, sortMode: '' },
  });
  assert.equal(fixtures[2].shell.style.display, 'grid');
});

test('sorts discovered ranking shells by title while preserving ranking route ownership', () => {
  const { list, fixtures, context } = loadRanking({
    enabled: true,
    filtersEnabled: true,
    showUnrated: true,
    sortMode: 'title',
  });

  assert.equal(context.WebnovelExtensionRuntime.route.page, 'ranking');
  assert.deepEqual(
    list.children.map((shell) => shell.querySelector('h3').textContent),
    ['Alpha', 'Beta', 'Gamma'],
  );
  assert.deepEqual(
    fixtures.map(({ shell }) => shell.style.display),
    ['grid', 'grid', 'grid'],
  );
});
