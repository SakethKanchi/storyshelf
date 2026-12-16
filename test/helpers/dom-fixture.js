const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceRoot = path.join(__dirname, '..', '..', 'src');
const dataKey = (name) => name.slice(5).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
const classes = (element) => element.className.split(/\s+/).filter(Boolean);

function matchesSimple(element, selector) {
  const tag = selector.match(/^[a-z][\w-]*/i)?.[0];
  if (tag && element.tagName !== tag.toUpperCase()) return false;
  for (const [, className, id, attr, op, value] of selector.slice(tag?.length || 0)
    .matchAll(/\.([\w-]+)|#([\w-]+)|\[([\w-]+)(?:([*^]?=)["']([^"']*)["'])?\]/g)) {
    if (className && !classes(element).includes(className)) return false;
    if (id && element.id !== id) return false;
    if (!attr) continue;
    const actual = element.getAttribute(attr);
    if (actual == null || (op === '=' && actual !== value)
      || (op === '*=' && !actual.includes(value)) || (op === '^=' && !actual.startsWith(value))) return false;
  }
  return true;
}

function matchesSelector(element, selector) {
  const parts = selector.trim().match(/(?:\[[^\]]+\]|[^\s[])+/g);
  if (!matchesSimple(element, parts.pop())) return false;
  while (parts.length) {
    const direct = parts.at(-1) === '>';
    if (direct) parts.pop();
    const ancestor = parts.pop();
    element = element.parentElement;
    while (!direct && element && !matchesSimple(element, ancestor)) element = element.parentElement;
    if (!element || (direct && !matchesSimple(element, ancestor))) return false;
  }
  return true;
}

class Element extends EventTarget {
  cloneNode() {
    return new this.constructor(this.tagName.toLowerCase(), { className: this.className, attributes: this.attributes });
  }

  constructor(tagName, options = {}) {
    super();
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.attributes = { ...(options.attributes || {}) };
    this.className = options.className || '';
    this.parentElement = null;
    this.children = [];
    this.ownText = options.text || '';
    this.writes = 0;
    const countWrites = (object) => new Proxy(object, {
      set: (target, key, value) => { this.writes++; target[key] = value; return true; },
      deleteProperty: (target, key) => { this.writes++; return delete target[key]; },
    });
    this.style = countWrites({ display: options.display || '' });
    this.dataset = countWrites({ ...(options.dataset || {}) });
    this.classList = {
      contains: (name) => classes(this).includes(name),
      toggle: (name, force = !classes(this).includes(name)) => {
        if (force !== classes(this).includes(name)) {
          this.className = force ? [...classes(this), name].join(' ') : classes(this).filter((part) => part !== name).join(' ');
        }
        return force;
      },
      add: (name) => this.classList.toggle(name, true),
      remove: (name) => this.classList.toggle(name, false),
    };
    this.width = options.width || 260;
    this.height = options.height || 180;
  }

  appendChild(child) { return this.insertBefore(child, null); }
  append(...children) {
    for (const child of children) this.appendChild(typeof child === 'string' ? new Element('span', { text: child }) : child);
  }
  prepend(child) { this.insertBefore(child, this.children[0] || null); }
  after(node) { this.parentElement.insertBefore(node, this.nextElementSibling); }
  get nextElementSibling() {
    return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] || null;
  }
  get isConnected() { return !!this.closest('html'); }
  insertBefore(child, before) {
    if (child === before) return child;
    if (child.parentElement) child.remove();
    child.parentElement = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, child);
    this.writes++;
    return child;
  }

  replaceChildren(...children) {
    this.children.slice().forEach((child) => child.remove());
    children.forEach((child) => this.appendChild(child));
  }

  remove() {
    if (!this.parentElement) return;
    this.parentElement.writes++;
    this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
    this.parentElement = null;
  }

  get textContent() { return this.ownText + this.children.map((child) => child.textContent).join(''); }
  set textContent(value) {
    this.writes++;
    this.ownText = String(value);
    this.children.forEach((child) => { child.parentElement = null; });
    this.children = [];
  }

  get className() { return this.attributes.class || ''; }
  set className(value) { this.setAttribute('class', value); }
  get id() { return this.attributes.id || ''; }
  set id(value) { this.setAttribute('id', value); }
  get src() { return this.getAttribute('src') || ''; }
  getAttribute(name) { return (name.startsWith('data-') ? this.dataset[dataKey(name)] : this.attributes[name]) ?? null; }
  hasAttribute(name) { return this.getAttribute(name) !== null; }
  setAttribute(name, value) {
    if (name.startsWith('data-')) this.dataset[dataKey(name)] = String(value);
    else { this.writes++; this.attributes[name] = String(value); }
  }
  removeAttribute(name) {
    if (name.startsWith('data-')) delete this.dataset[dataKey(name)];
    else { this.writes++; delete this.attributes[name]; }
  }
  focus() {}

  matches(selector) { return selector.split(',').some((part) => matchesSelector(this, part)); }
  querySelectorAll(selector) {
    const result = [];
    const visit = (element) => {
      if (element.matches(selector)) result.push(element);
      element.children.forEach(visit);
    };
    this.children.forEach(visit);
    return result;
  }
  querySelector(selector) {
    if (selector.startsWith(':scope > ')) return this.children.find((child) => child.matches(selector.slice(10))) || null;
    return this.querySelectorAll(selector)[0] || null;
  }
  closest(selector) {
    for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node;
    return null;
  }
  getBoundingClientRect() { return { width: this.width, height: this.height }; }
}

function loadSource(context, file, options = {}) {
  context.setTimeout ??= setTimeout;
  context.clearTimeout ??= clearTimeout;
  context.URL ??= URL;
  vm.runInNewContext(fs.readFileSync(path.join(sourceRoot, file), 'utf8'), context, { filename: file, ...options });
}

function loadSources(context, files, options = {}) {
  files.forEach((file) => loadSource(context, file, options));
}

function gmStorage(data = {}) {
  const listeners = [];
  return {
    GM_getValue: (key, fallback) => (key in data ? data[key] : fallback),
    GM_setValue: (key, value) => {
      const previous = data[key];
      data[key] = value;
      listeners.filter((entry) => entry.key === key).forEach((entry) => entry.listener(key, previous, value, false));
    },
    GM_addValueChangeListener: (key, listener) => listeners.push({ key, listener }),
  };
}

function pageFixture(pathname, data = {}, { fetch, autoIntersect = true, globals = {} } = {}) {
  const html = new Element('html');
  const body = html.appendChild(new Element('body'));
  const events = new EventTarget();
  const frames = [];
  const observers = new Set();
  const intersections = new Map();
  const visibility = (target, shown) => ({ target, isIntersecting: shown, intersectionRatio: Number(shown) });
  const document = {
    body,
    documentElement: html,
    createElement(tag) {
      const element = new Element(tag);
      if (tag === 'template') {
        element.content = {};
        Object.defineProperty(element, 'innerHTML', {
          set() { element.content.firstChild = new Element('svg', { className: 'ss-icon' }); },
        });
      }
      return element;
    },
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (selector) => html.querySelector(selector),
    querySelectorAll: (selector) => html.querySelectorAll(selector),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
  };
  const context = {
    document,
    location: new URL(pathname, 'https://www.webnovel.com'),
    URL,
    URLSearchParams,
    history: { pushState() {}, replaceState() {} },
    addEventListener() {},
    setTimeout,
    queueMicrotask,
    requestIdleCallback: (callback) => callback(),
    requestAnimationFrame: (callback) => frames.push(callback),
    IntersectionObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target) {
        intersections.set(target, this.callback);
        if (autoIntersect) queueMicrotask(() => {
          if (intersections.has(target)) this.callback([visibility(target, true)]);
        });
      }
      unobserve(target) { intersections.delete(target); }
    },
    fetch,
    ...globals,
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe() { observers.add(this.callback); }
      disconnect() { observers.delete(this.callback); }
    },
    CustomEvent: Event,
    ...gmStorage(data),
  };
  return {
    body, document, data,
    load(...files) {
      loadSources(context, ['book-state.js', 'storage-adapter.js', 'route-gate.js', 'content-script.js', 'ui-kit.js', 'page-layouts.js', ...files]);
      return this.settle();
    },
    settle: () => new Promise(setImmediate),
    settings(settings) { context.GM_setValue('settings', { ...data.settings, ...settings }); return this.settle(); },
    books(books) {
      context.GM_setValue('books', books);
      document.dispatchEvent(new Event('webnovel-extension-books-changed'));
      return this.settle();
    },
    navigate(path) {
      context.location = new URL(path, context.location);
      context.history.pushState();
      return this.settle();
    },
    intersect(target, shown = true) { intersections.get(target)?.([visibility(target, shown)]); return this.settle(); },
    domPass(addedNodes, removedNodes = []) {
      observers.forEach((callback) => callback([{ addedNodes, removedNodes }]));
      frames.splice(0).forEach((callback) => callback());
    },
    interact(target, type, properties = {}) {
      const event = new Event(type, { cancelable: true });
      for (const [key, value] of Object.entries({ target, ...properties })) Object.defineProperty(event, key, { value });
      target.dispatchEvent(event);
      if (!event.cancelBubble) document.dispatchEvent(event);
      return this.settle();
    },
    click(target) { return this.interact(target, 'click'); },
    writes: () => html.writes + html.querySelectorAll('*').reduce((sum, node) => sum + node.writes, 0),
  };
}

module.exports = { Element, gmStorage, loadSource, loadSources, pageFixture };
