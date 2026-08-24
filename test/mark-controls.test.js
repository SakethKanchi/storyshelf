const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Node {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.className = options.className || '';
    this.id = '';
    this.dataset = {};
    this.attributes = { ...(options.attributes || {}) };
    this.textContent = options.text || '';
    this.style = {};
    this.classList = {
      toggle: (name, value) => {
        this.className = value ? `${this.className} ${name}`.trim() : this.className.replace(new RegExp(`\\b${name}\\b`, 'g'), '').trim();
      },
      add: (name) => { this.className = `${this.className} ${name}`.trim(); },
      remove: (name) => { this.className = this.className.replace(new RegExp(`\\b${name}\\b`, 'g'), '').trim(); },
    };
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  prepend(child) {
    child.parentElement = this;
    this.children.unshift(child);
    return child;
  }
  replaceChildren(...children) {
    this.children = [];
    children.forEach((child) => this.appendChild(child));
  }



  getAttribute(name) { return this.attributes[name] ?? null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  focus() {}

  getBoundingClientRect() { return { width: 260, height: 180 }; }

  matches(selector) {
    if (selector === 'img') return this.tagName === 'IMG';
    if (selector === 'h1') return this.tagName === 'H1';
    if (selector === 'a[href*="/book/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    if (selector.startsWith('button[data-mark]')) return this.tagName === 'BUTTON' && !!this.dataset.mark;
    return false;
  }

  querySelectorAll(selector) {
    const result = [];
    const visit = (node) => {
      if (selector.includes(',') ? selector.split(',').some((part) => node.matches(part.trim())) : node.matches(selector)) result.push(node);
      node.children.forEach(visit);
    };
    this.children.forEach(visit);
    return result;
  }

  querySelector(selector) {
    if (selector.startsWith(':scope > ')) {
      const childSelector = selector.slice(10);
      return this.children.find((child) => child.matches(childSelector)) || null;
    }
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    let node = this;
    while (node) {
      if (selector.includes('button') && node.tagName === 'BUTTON') return node;
      if (selector.includes('.webnovel-extension-mark-bar') && node.className.includes('webnovel-extension-mark-bar')) return node;
      if (selector.includes('.webnovel-extension-book-actions') && node.className.includes('webnovel-extension-book-actions')) return node;
      node = node.parentElement;
    }
    return null;
  }
}

test('keeps mark controls outside the cover anchor layout and restores them for new cards', async () => {
  const body = new Node('body');
  const card = new Node('article');
  card.style.position = 'absolute';
  const cover = new Node('a', { attributes: { href: '/book/Novel_123456789' } });
  cover.appendChild(new Node('img'));
  card.appendChild(cover);
  card.appendChild(new Node('h3', { text: 'Novel' }));
  body.appendChild(card);

  const html = new Node('html');
  let observer = null;
  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      observer = this;
    }

    observe() {}
    disconnect() {}
  }
  const document = {
    body,
    documentElement: html,
    createElement(tagName) { return new Node(tagName); },
    getElementById(id) { return html.children.find((node) => node.id === id) || null; },
    querySelector(selector) {
      if (selector.startsWith('.webnovel-extension-mark-bar')) return body.querySelector(selector);
      return null;
    },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
    addEventListener() {},
  };
  const context = {
    document,
    getComputedStyle: (element) => ({ position: element.style.position || 'static' }),
    CustomEvent: class {},
    MutationObserver: FakeMutationObserver,
    browser: {},
    WebnovelBookState: {
      canonicalBookId: (value) => String(value).replace(/^.*_/, ''),
      cleanBookTitle: (value) => String(value || '').trim(),
      applyMark: () => ({ mark: 'like', title: '', updatedAt: 1 }),
    },
    WebnovelExtensionStorage: { async getBooks() { return {}; } },
    WebnovelExtensionOnRuntime(listener) {
      listener({ route: { kind: 'list', page: 'stories' } });
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'page-layouts.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'mark-controls.js'), 'utf8'), context);
  const style = html.children.find((node) => node.id === 'webnovel-extension-mark-style');
  assert.ok(style);
  assert.doesNotMatch(style.textContent, /webnovel-extension-mark-host\s*{\s*position/);

  const bar = card.children.find((child) => child.className.includes('webnovel-extension-mark-bar'));
  assert.ok(bar);
  assert.equal(card.style.position, 'absolute');
  assert.equal(bar.parentElement, card);
  assert.notEqual(bar.parentElement, cover);

  const newCard = new Node('article');
  const newCover = new Node('a', { attributes: { href: '/book/Novel_987654321' } });
  newCover.appendChild(new Node('img'));
  newCard.appendChild(newCover);
  newCard.appendChild(new Node('h3', { text: 'New novel' }));
  body.appendChild(newCard);
  observer.callback([{ target: body, addedNodes: [newCard], removedNodes: [] }]);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.ok(newCard.children.some((child) => child.className.includes('webnovel-extension-mark-bar')));
});

test('does not observe the entire document on book routes', () => {
  const body = new Node('body');
  const html = new Node('html');
  let observed = false;
  class FakeMutationObserver {
    observe() { observed = true; }
    disconnect() {}
  }
  const document = {
    body,
    documentElement: html,
    createElement(tagName) { return new Node(tagName); },
    getElementById(id) { return html.children.find((node) => node.id === id) || null; },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener() {},
  };
  const context = {
    document,
    getComputedStyle: () => ({ position: 'static' }),
    CustomEvent: class {},
    MutationObserver: FakeMutationObserver,
    browser: {},
    WebnovelBookState: {
      canonicalBookId: (value) => String(value),
      cleanBookTitle: (value) => String(value || '').trim(),
      applyMark: () => null,
    },
    WebnovelExtensionStorage: { async getBooks() { return {}; } },
    WebnovelExtensionOnRuntime(listener) {
      listener({ route: { kind: 'book', rawBookId: '123' } });
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'page-layouts.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'mark-controls.js'), 'utf8'), context);
  assert.equal(observed, false);
});

test('follows a book from its detail actions and stores metadata', async () => {
  const body = new Node('body');
  const link = new Node('a', { attributes: { href: '/book/Novel_123456789' } });
  const heading = new Node('h1', { text: 'Novel title' });
  body.appendChild(link);
  body.appendChild(heading);
  const html = new Node('html');
  let clickHandler = null;
  let saved = null;
  const document = {
    body,
    documentElement: html,
    createElement(tagName) { return new Node(tagName); },
    getElementById(id) { return html.children.find((node) => node.id === id) || null; },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
    querySelector(selector) {
      if (selector.includes('h1')) return heading;
      return body.querySelector(selector);
    },
    addEventListener(type, listener) {
      if (type === 'click') clickHandler = listener;
    },
    dispatchEvent() {},
  };
  const context = {
    document,
    getComputedStyle: () => ({ position: 'static' }),
    CustomEvent: class {},
    MutationObserver: class {},
    browser: {},
    WebnovelBookState: {
      canonicalBookId: (value) => String(value).replace(/^.*_/, ''),
      cleanBookTitle: (value) => String(value || '').trim(),
      applyMark: () => null,
      isWanted: (book) => !!(book && book.followed),
    },
    WebnovelExtensionStorage: {
      async getBooks() { return saved ? { '123456789': saved } : {}; },
      async updateBook(id, update) {
        saved = update(saved || {});
        return saved;
      },
    },
    WebnovelExtensionOnRuntime(listener) {
      listener({ route: { kind: 'book', rawBookId: 'Novel_123456789' } });
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'page-layouts.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'mark-controls.js'), 'utf8'), context);
  await new Promise((resolve) => setTimeout(resolve, 0));

  const actions = body.children.find((node) => node.className.includes('webnovel-extension-book-actions'));
  const follow = actions && actions.children.find((node) => node.dataset.action === 'follow');
  assert.ok(follow);
  assert.equal(follow.textContent, 'Follow');
  clickHandler({ target: follow, preventDefault() {}, stopPropagation() {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(saved.followed, true);
  assert.equal(saved.title, 'Novel title');
});
