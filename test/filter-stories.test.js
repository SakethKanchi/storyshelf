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
    this.dataset = { ...(options.dataset || {}) };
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
      return this.tagName === 'A' && /\/tags?\//.test(this.getAttribute('href') || '');
    }
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple === 'li') return this.tagName === 'LI';
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple === '.g_book_item') return this.className.split(/\s+/).includes('g_book_item');
    if (simple.includes('[class*="title"]')) return this.className.toLowerCase().includes('title');
    if (simple.includes('[class*="story-item"]')) return this.className.includes('story-item');
    if (simple.includes('[class*="book-item"]')) return this.className.includes('book-item');
    if (simple.includes('[class*="shelf"]') && simple.includes('li')) {
      return this.tagName === 'LI' && this.parentElement && this.parentElement.className.includes('shelf');
    }
    return false;
  }

  querySelectorAll(selector) {
    const selectors = selector.split(',');
    const matches = [];
    const visit = (element) => {
      if (selectors.some((part) => element.matches(part))) matches.push(element);
      element.children.forEach(visit);
    };
    this.children.forEach(visit);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    let element = this;
    while (element) {
      if (element.matches(selector)) return element;
      if (selector === 'li' && element.tagName === 'LI') return element;
      if (selector.includes('[class*="story-item"]') && element.className.includes('story-item')) return element;
      if (selector.includes('[class*="book-item"]') && element.className.includes('book-item')) return element;
      if (selector.includes('.g_col') && element.className.split(/\s+/).includes('g_col')) return element;
      if (selector.includes('.g_book_item') && element.className.split(/\s+/).includes('g_book_item')) return element;
      element = element.parentElement;
    }
    return null;
  }

  getBoundingClientRect() {
    return { width: this.width, height: this.height };
  }
}

function makeStory({ id, title, tags = [], rating, chapters, stones, display = 'grid' }) {
  const shell = new Element('li', { display });
  const card = new Element('article', { className: 'g_book_item g_col' });
  card.appendChild(new Element('a', { attributes: { href: `/book/${title}_${id}` } }));
  card.appendChild(new Element('h3', { text: title }));
  tags.forEach((tag) => {
    card.appendChild(new Element('a', { attributes: { href: `/tags/${tag}` }, text: tag }));
  });
  const metadata = [
    `Rating: ${rating == null ? 'N/A' : rating}`,
    chapters == null ? 'Chapters: N/A' : `${chapters} chapters`,
    stones == null ? 'Stones: N/A' : `${stones} stones`,
  ].join(' · ');
  card.appendChild(new Element('span', { text: metadata }));
  shell.appendChild(card);
  return shell;
}

function loadStories({ stories, settings, books = {} }) {
  const body = new Element('body');
  const list = new Element('ul', { className: 'stories-list' });
  stories.forEach((story) => list.appendChild(makeStory(story)));
  body.appendChild(list);

  const data = { books, settings: { ...settings } };
  const listeners = [];
  const runtime = { route: { kind: 'list', page: 'stories' }, settings: data.settings };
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
    location: { pathname: '/stories' },
    setTimeout,
    requestIdleCallback(callback) { callback(); },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    CustomEvent: class { constructor(type) { this.type = type; } },
    browser: { storage: { local: {
      async get(key) { return { [key]: data[key] }; },
      async set(values) { Object.assign(data, values); },
    } } },
    WebnovelExtensionRuntime: runtime,
    WebnovelExtensionOnRuntime(listener) {
      listeners.push(listener);
      listener(runtime);
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  for (const file of ['book-state.js', 'storage-adapter.js', 'filter-rules.js', 'page-layouts.js', 'list-filter.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), context);
  }

  return {
    context,
    list,
    shells: list.children,
    data,
    updateSettings(nextSettings) {
      runtime.settings = { ...runtime.settings, ...nextSettings };
      data.settings = runtime.settings;
      listeners.forEach((listener) => listener(runtime));
    },
  };
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function titles(shells) {
  return shells.map((shell) => shell.querySelector('h3').textContent);
}

test('filters stories cards by included and excluded tags', async () => {
  const fixture = loadStories({
    stories: [
      { id: '100001', title: 'Magic Quest', tags: ['magic', 'adventure'], rating: 4.5, chapters: 80, stones: 600 },
      { id: '100002', title: 'Harem Quest', tags: ['magic', 'harem'], rating: 4.5, chapters: 80, stones: 600 },
      { id: '100003', title: 'Plain Quest', tags: ['adventure'], rating: 4.5, chapters: 80, stones: 600 },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      includedTags: ['magic'],
      excludedTags: ['harem'],
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();

  assert.equal(fixture.context.WebnovelExtensionRuntime.route.page, 'stories');
  assert.equal(fixture.shells.length, 3, 'stories layout discovers each one-book shell');
  assert.equal(fixture.shells[0].style.display, 'grid');
  assert.equal(fixture.shells[1].style.display, 'none');
  assert.equal(fixture.shells[2].style.display, 'none');
});

test('applies stories minimum rating, chapters, and stones thresholds', async () => {
  const fixture = loadStories({
    stories: [
      { id: '110001', title: 'All Thresholds Met', rating: 4.5, chapters: 120, stones: 900 },
      { id: '110002', title: 'Rating Too Low', rating: 3.9, chapters: 120, stones: 900 },
      { id: '110003', title: 'Chapters Too Low', rating: 4.5, chapters: 99, stones: 900 },
      { id: '110004', title: 'Stones Too Low', rating: 4.5, chapters: 120, stones: 899 },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      minRating: 4,
      minChapters: 100,
      minStones: 900,
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();

  assert.deepEqual(fixture.shells.map((shell) => shell.style.display), ['grid', 'none', 'none', 'none']);
});

test('hides saved stories when the library-hiding setting is enabled', async () => {
  const fixture = loadStories({
    stories: [
      { id: '120001', title: 'Not Saved', rating: 4, chapters: 40, stones: 400 },
      { id: '120002', title: 'Saved Story', rating: 4, chapters: 40, stones: 400 },
    ],
    books: {
      '120002': { mark: 'like', updatedAt: 1 },
    },
    settings: {
      enabled: true,
      filtersEnabled: true,
      hideLibraryBooks: true,
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();

  assert.equal(fixture.shells[0].style.display, 'grid');
  assert.equal(fixture.shells[1].style.display, 'none');
});

test('sorts stories shells in the configured order', async () => {
  const fixture = loadStories({
    stories: [
      { id: '130001', title: 'Middle Story', rating: 4, chapters: 40, stones: 400 },
      { id: '130002', title: 'Longest Story', rating: 4, chapters: 120, stones: 1200 },
      { id: '130003', title: 'Shortest Story', rating: 4, chapters: 10, stones: 100 },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      showUnrated: true,
      sortMode: 'chaptersAsc',
    },
  });
  await settle();

  assert.deepEqual(titles(fixture.shells), ['Shortest Story', 'Middle Story', 'Longest Story']);
});

test('restores the original stories shell display after settings change', async () => {
  const fixture = loadStories({
    stories: [
      { id: '140001', title: 'Visible Story', tags: ['magic'], rating: 4, chapters: 40, stones: 400, display: 'flex' },
      { id: '140002', title: 'Temporarily Hidden', tags: ['harem'], rating: 4, chapters: 40, stones: 400, display: 'grid' },
    ],
    settings: {
      enabled: true,
      filtersEnabled: true,
      excludedTags: ['harem'],
      showUnrated: true,
      sortMode: '',
    },
  });
  await settle();
  assert.equal(fixture.shells[0].style.display, 'flex');
  assert.equal(fixture.shells[1].style.display, 'none');

  fixture.updateSettings({ excludedTags: [] });
  await settle();

  assert.equal(fixture.shells[0].style.display, 'flex');
  assert.equal(fixture.shells[1].style.display, 'grid');
});
