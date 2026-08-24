const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

class Node {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.className = '';
    this.id = '';
    this.textContent = '';
    this.attributes = {};
    this.listeners = {};
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  remove() {
    if (this.parentElement) {
      this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
    }
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
}

function loadEntry(routeKind, sent = null) {
  const body = new Node('body');
  const html = new Node('html');
  const document = {
    body,
    documentElement: html,
    createElement(tagName) { return new Node(tagName); },
    getElementById(id) { return [...html.children, ...body.children].find((node) => node.id === id) || null; },
    querySelector(selector) {
      if (selector === '.webnovel-extension-library-entry') return body.children.find((node) => node.className === selector.slice(1)) || null;
      return null;
    },
    querySelectorAll() { return []; },
  };
  const context = {
    document,
    browser: { runtime: {
      getURL: (file) => `moz-extension://test/${file}`,
      sendMessage: async (message) => { if (sent) sent.push(message); },
    } },
    MutationObserver: class { observe() {} disconnect() {} },
    requestIdleCallback(callback) { callback(); },
    setTimeout,
    globalThis: null,
  };
  context.globalThis = context;
  context.WebnovelExtensionOnRuntime = (listener) => {
    listener({ route: { kind: routeKind } });
    return () => {};
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'library-entry.js'), 'utf8'),
    context
  );
  return body;
}

test('adds a link to the dedicated library page on native library routes', () => {
  const body = loadEntry('library');
  const link = body.children[0];
  assert.equal(link.className, 'webnovel-extension-library-entry');
  assert.equal(link.href, 'moz-extension://test/src/library.html');
  assert.equal(link.textContent, 'Open StoryShelf library');
});

test('routes native library entry clicks through the extension background', async () => {
  const sent = [];
  const body = loadEntry('library', sent);
  const link = body.children[0];
  const event = { preventDefault() { this.prevented = true; }, stopPropagation() {} };
  link.listeners.click(event);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'open-library');
});

test('does not add the dedicated library link on other routes', () => {
  assert.equal(loadEntry('list').children.length, 0);
});
