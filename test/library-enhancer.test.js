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
    this.value = '';
    this.type = '';
    this.hidden = false;
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.listeners = {};
    this.classList = {
      toggle: (name, force) => {
        const names = new Set(this.className.split(/\s+/).filter(Boolean));
        if (force) names.add(name);
        else names.delete(name);
        this.className = [...names].join(' ');
      },
      contains: (name) => this.className.split(/\s+/).includes(name),
    };
  }
  get isConnected() {
    let current = this;
    while (current.parentElement) current = current.parentElement;
    return current.tagName === 'HTML';
  }

  appendChild(child) {
    if (child.parentElement === this) this.children = this.children.filter((current) => current !== child);
    else if (child.parentElement) child.parentElement.children = child.parentElement.children.filter((current) => current !== child);
    child.parentElement = this;
    this.children.push(child);
    return child;
  }


  append(...children) {
    children.flat().forEach((child) => this.appendChild(child));
  }

  insertBefore(child, reference) {
    child.parentElement = this;
    const index = this.children.indexOf(reference);
    if (index === -1) this.children.push(child);
    else this.children.splice(index, 0, child);
    return child;
  }

  insertAdjacentElement(position, child) {
    if (!this.parentElement) return child;
    if (position === 'beforebegin') {
      this.parentElement.insertBefore(child, this);
      return child;
    }
    if (position !== 'afterend') return child;
    this.parentElement.insertBefore(child, this.parentElement.children[this.parentElement.children.indexOf(this) + 1] || null);
    return child;
  }

  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
    this.parentElement = null;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    if (name === 'href' && this.href) return this.href;
    return this.attributes[name] ?? null;
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  matches(selector) {
    const simple = selector.trim();
    if (simple === 'h3') return this.tagName === 'H3';
    if (simple === 'strong') return this.tagName === 'STRONG';
    if (simple === 'img') return this.tagName === 'IMG';
    if (simple === '[data-library-field]') return this.dataset.libraryField != null;
    if (simple === '.m-book') return this.classList.contains('m-book');
    if (simple.startsWith('.')) return this.classList.contains(simple.slice(1));
    if (simple === 'ul.lib-books') return this.tagName === 'UL' && this.classList.contains('lib-books');
    if (simple === 'ul.lib-books > li') return this.tagName === 'LI' && this.parentElement?.matches('ul.lib-books');
    if (simple === 'a[href*="/book/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/book/');
    if (simple === '[data-library-filter]') return this.dataset.libraryFilter != null;
    if (simple === '[data-library-action]') return this.dataset.libraryAction != null;
    if (simple === 'a') return this.tagName === 'A';
    const field = simple.match(/^\[data-library-field="([^"]+)"\]$/);
    if (field) return this.dataset.libraryField === field[1];
    return false;
  }

  closest(selector) {
    let current = this;
    while (current) {
      if (current.matches(selector)) return current;
      current = current.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const result = [];
    const visit = (node) => {
      node.children.forEach((child) => {
        if (child.matches(selector)) result.push(child);
        visit(child);
      });
    };
    visit(this);
    return result;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function makeCard(title, chapter, total, href) {
  const card = new Node('li');
  card.className = 'g_col';
  const body = new Node('div');
  body.className = 'm-book';
  const link = new Node('a');
  link.setAttribute('href', href);
  const image = new Node('img');
  link.appendChild(image);
  const heading = new Node('h3');
  heading.textContent = title;
  link.appendChild(heading);
  const progress = new Node('strong');
  progress.textContent = `Progress ${chapter}/${total}`;
  body.appendChild(link);
  body.appendChild(progress);
  card.appendChild(body);
  return card;
}

async function loadLibrary(books = null, followCheck = null) {
  const html = new Node('html');
  const body = new Node('body');
  html.appendChild(body);
  const list = new Node('ul');
  list.className = 'g_row lib-books';
  body.appendChild(list);
  list.append(
    makeCard('Gamma story', 2, 10, '/book/gamma/3'),
    makeCard('Alpha story', 10, 10, '/book/alpha/11'),
    makeCard('Beta story', 4, 12, '/book/beta/5')
  );
  const document = {
    body,
    documentElement: html,
    createElement(tagName) { return new Node(tagName); },
    createTextNode(text) { const node = new Node('#text'); node.textContent = text; return node; },
    getElementById(id) { return html.querySelectorAll(`#${id}`)[0] || null; },
    querySelector(selector) { return html.querySelector(selector); },
    querySelectorAll(selector) { return html.querySelectorAll(selector); },
    addEventListener() {},
  };
  const context = {
    document,
    ...(books ? { WebnovelExtensionStorage: { async getBooks() { return books; } } } : {}),
    ...(followCheck ? { WebnovelExtensionFollowRefresh: { check: followCheck } } : {}),
    setTimeout(callback) { callback(); return 1; },
    requestIdleCallback(callback) { callback(); },
    WebnovelExtensionOnRuntime(listener) { listener({ route: { kind: 'library' } }); },
    globalThis: null,
  };
  context.globalThis = context;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'library-enhancer.js'), 'utf8'),
    context
  );
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  return { body, list, root: body.querySelector('.webnovel-extension-native-library-tools') };
}

test('enhances native library cards with responsive controls and progress actions', async () => {
  const { list, root } = await loadLibrary();
  assert.equal(root.querySelector('.webnovel-extension-native-library-tools-summary').textContent, '3 books · 2 in progress · 1 up to date');
  assert.equal(list.querySelectorAll('.webnovel-extension-native-meter').length, 3);
  assert.equal(list.querySelectorAll('.webnovel-extension-native-continue').length, 3);
  assert.equal(list.querySelectorAll('.webnovel-extension-native-continue')[0].getAttribute('href'), '/book/gamma/3');
});

test('filters, searches, sorts, and clears the native library view', async () => {
  const { list, root } = await loadLibrary();
  const search = root.querySelector('[data-library-field="query"]');
  search.value = 'alpha';
  root.listeners.input({ target: search });
  assert.equal([...list.children].filter((card) => !card.hidden).length, 1);
  assert.equal([...list.children].find((card) => !card.hidden).querySelector('h3').textContent, 'Alpha story');

  const sort = root.querySelector('[data-library-field="sort"]');
  sort.value = 'title';
  root.listeners.change({ target: sort });
  assert.equal(list.children[0].querySelector('h3').textContent, 'Alpha story');

  const clear = root.querySelector('[data-library-action]');
  const headerActions = root.querySelector('.webnovel-extension-native-library-tools-header-actions');
  assert.equal(clear.parentElement, headerActions);
  root.listeners.click({ target: clear });
  assert.equal(root.querySelector('[data-library-field="query"]').value, '');
  assert.equal([...list.children].filter((card) => !card.hidden).length, 3);
});

test('filters liked books using the stored like mark', async () => {
  const { list, root } = await loadLibrary({
    gamma: { mark: 'like' },
    beta: { mark: 'like' },
  });
  const liked = root.querySelectorAll('[data-library-filter]').find((button) => button.dataset.libraryFilter === 'liked');
  assert.equal(liked.textContent, 'Liked');
  root.listeners.click({ target: liked });
  const visible = [...list.children].filter((card) => !card.hidden);
  assert.equal(visible.length, 2);
  assert.deepEqual(visible.map((card) => card.querySelector('h3').textContent), ['Gamma story', 'Beta story']);
});

test('filters up-to-date books without changing native book links', async () => {
  const { list, root } = await loadLibrary();
  const finished = root.querySelectorAll('[data-library-filter]').find((button) => button.dataset.libraryFilter === 'finished');
  assert.equal(finished.textContent, 'Up to date');
  root.listeners.click({ target: finished });
  const visible = [...list.children].filter((card) => !card.hidden);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].querySelector('a').getAttribute('href'), '/book/alpha/11');
});

test('highlights fresh chapters and exposes a live check action', async () => {
  let checks = 0;
  const { list, root } = await loadLibrary(
    { gamma: { freshChapters: 3 } },
    async () => { checks += 1; }
  );
  const card = list.children[0];
  assert.equal(card.classList.contains('webnovel-extension-native-has-new'), true);
  assert.equal(card.querySelector('.webnovel-extension-native-new').textContent, '3 new chapters');
  assert.equal(card.querySelector('.webnovel-extension-native-continue').textContent, 'Read new chapters');
  const check = root.querySelectorAll('[data-library-action]').find((button) => button.dataset.libraryAction === 'check-follow');
  root.listeners.click({ target: check });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(checks, 1);
  assert.equal(check.textContent, 'Check for new chapters');
});
