const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Node {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.className = options.className || '';
    this._textContent = '';
    this.textContentWrites = 0;
    Object.defineProperty(this, 'textContent', {
      get: () => this._textContent,
      set: (value) => {
        this.textContentWrites += 1;
        this._textContent = String(value);
      },
    });
    this.textContent = options.text || '';
    this.textContentWrites = 0;
    this.attributes = { ...(options.attributes || {}) };
    this.children = [];
    this.parentElement = null;
    this.dataset = {};
    this.style = {};
    this.width = 280;
    this.height = 180;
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

  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
  }

  getAttribute(name) { return this.attributes[name] ?? null; }

  matches(selector) {
    const simple = selector.trim();
    if (simple === '.g_col') return this.className.split(/\s+/).includes('g_col');
    if (simple === 'a[href*="/book/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    if (simple === 'h1' || simple === 'h2' || simple === 'h3') return this.tagName === simple.toUpperCase();
    if (simple.includes('[class*="title"]')) return this.className.includes('title');
    if (simple === '.webnovel-extension-card-progress') return this.className === simple.slice(1);
    return false;
  }

  querySelectorAll(selector) {
    const selectors = selector.split(',').map((part) => part.trim());
    const result = [];
    const visit = (node) => {
      if (selectors.some((part) => node.matches(part))) result.push(node);
      node.children.forEach(visit);
    };
    this.children.forEach(visit);
    return result;
  }

  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }

  closest(selector) {
    let node = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }

  getBoundingClientRect() { return { width: this.width, height: this.height }; }
}

function loadList() {
  const html = new Node('html');
  const body = new Node('body');
  html.appendChild(body);
  const card = new Node('article', { className: 'g_col' });
  const link = new Node('a', { attributes: { href: '/book/123456' } });
  const title = new Node('h3', { text: 'Saved story' });
  card.appendChild(link);
  card.appendChild(title);
  body.appendChild(card);
  const style = new Node('style');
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
    getElementById(id) { return id === 'webnovel-extension-progress-style' ? style : null; },
    querySelector(selector) { return body.querySelector(selector); },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
    addEventListener() {},
    dispatchEvent() {},
  };
  const context = {
    document,
    MutationObserver: FakeMutationObserver,
    WebnovelBookState: {
      canonicalBookId(value) { return String(value).replace(/^.*\//, ''); },
      cleanBookTitle(value) { return String(value || '').trim(); },
    },
    WebnovelExtensionPageLayouts: { forRoute() { return { cardSelectors: ['.g_col'] }; } },
    WebnovelExtensionStorage: { async getBooks() { return { '123456': { chapter: 12, totalChapters: 40 } }; } },
    WebnovelExtensionOnRuntime(listener) {
      listener({ route: { kind: 'list', page: 'stories' }, settings: {} });
      return () => {};
    },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'progress-tracker.js'), 'utf8'), context);
  return { card, get observer() { return observer; } };
}

test('renders saved reading progress inside story cards', async () => {
  const { card } = loadList();
  await new Promise((resolve) => setImmediate(resolve));
  const progress = card.querySelector('.webnovel-extension-card-progress');
  assert.ok(progress);
  assert.equal(progress.textContent, 'Reading · chapter 12 / 40');
});

test('does not rewrite extension progress after its own DOM mutation', async () => {
  const loaded = loadList();
  await new Promise((resolve) => setImmediate(resolve));
  const progress = loaded.card.querySelector('.webnovel-extension-card-progress');
  const writes = progress.textContentWrites;
  loaded.observer.callback([{ target: progress, addedNodes: [], removedNodes: [] }]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(progress.textContentWrites, writes);
});
