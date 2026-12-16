const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, gmStorage, loadSources } = require('./helpers/dom-fixture');

const BOOK = '12345678';
const FIRST = '456';
const SECOND = '457';
const THIRD = '458';
const ORIGIN = 'https://www.webnovel.com';
const path = (slug, id) => `/book/clockwork-tales_${BOOK}/${slug}_${id}`;

class Node extends Element {
  append(...children) { children.forEach((child) => this.appendChild(child)); }
  scrollIntoView() { this.scrolledIntoView = true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
}

function catalogFixture() {
  const catalog = new Node('main');
  function volume(title) {
    const group = new Node('section', { className: 'volume-item' });
    const list = new Node('ol');
    group.append(new Node('h4', { text: title }), list);
    catalog.append(group);
    return list;
  }
  function entry(list, href, number, title, locked) {
    const li = new Node('li');
    const link = new Node('a', { attributes: { href } });
    if (number) link.append(new Node('span', { className: '_num', text: number }));
    link.append(new Node('strong', { text: title }), new Node('small', { text: '4 years ago' }));
    if (locked) link.append(new Node('use', { attributes: { 'xlink:href': '#i-lock' } }));
    li.append(link);
    list.append(li);
  }
  const first = volume('Volume 1: The Workshop');
  entry(first, path('the-first-gear', FIRST), '1', 'The First Gear');
  entry(first, path('a-second-gear', SECOND), '2', 'A Second Gear');
  entry(first, `https://elsewhere.example${path('external', THIRD)}`, '3', 'Untrusted chapter');
  const second = volume('Volume 2: The Station');
  entry(second, path('the-last-train', THIRD), '3', 'The Last Train', true);
  entry(second, path('three-lights', '459'), '30', 'Three Lights');
  return catalog;
}

async function readerFixture(settings = {}, session = new Map(), pathname = path('a-second-gear', SECOND)) {
  const data = { settings };
  const html = new Node('html');
  const head = html.appendChild(new Node('head'));
  const body = html.appendChild(new Node('body'));
  const events = new EventTarget();
  const window = new EventTarget();
  const assigned = [];
  const requests = [];
  const frames = [];
  const document = {
    documentElement: html, body,
    scrollingElement: { scrollHeight: 9000, scrollTop: 5000, clientHeight: 900 },
    createElement: (tag) => new Node(tag),
    querySelector: html.querySelector.bind(html),
    querySelectorAll: html.querySelectorAll.bind(html),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  const location = new URL(ORIGIN + pathname);
  location.assign = (href) => assigned.push(new URL(href, location).href);
  const context = {
    document, URL, location, ...gmStorage(data),
    history: { pushState() {}, replaceState() {} }, setTimeout, queueMicrotask,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    requestAnimationFrame: (callback) => frames.push(callback), cancelAnimationFrame() {},
    sessionStorage: { getItem: (key) => session.get(key), setItem: (key, value) => session.set(key, value) },
    DOMParser: class { parseFromString() { return catalogFixture(); } },
    unsafeWindow: {
      fetch: async (url) => { requests.push(url); return { ok: true, text: async () => '<main>Catalog</main>' }; },
    },
    StoryShelfUI: { button: (text) => new Node('button', { text }), icon: () => new Node('svg') },
  };
  const header = body.appendChild(new Node('header', { className: 'cha-header' }));
  header.append(new Node('div', { className: 'cha-hd-sd' }));
  const article = body.appendChild(new Node('article', { className: 'cha-page' }));
  const words = article.appendChild(new Node('div', { className: `cha-words _font_${SECOND}` }));
  words.getBoundingClientRect = () => ({ top: 100, height: 2000 });
  loadSources(context, ['book-state.js', 'storage-adapter.js', 'route-gate.js', 'content-script.js', 'reader-tools.js']);
  const settle = () => new Promise(setImmediate);
  async function fire(type, properties, eventTarget = events) {
    const event = new Event(type, { cancelable: true });
    Object.entries(properties).forEach(([key, value]) => Object.defineProperty(event, key, { value }));
    eventTarget.dispatchEvent(event);
    await settle();
    return event;
  }
  await settle();
  return { html, head, body, data, requests, assigned, fire, words, window,
    frame: () => frames.splice(0).forEach((callback) => callback()),
    scroll: () => window.dispatchEvent(new Event('scroll')),
    setSettings: async (patch) => { await context.WebnovelExtensionStorage.updateSettings(patch); await settle(); },
    key: (key, props = {}) => fire('keydown', { key, target: body, ...props }),
    link: (rel, href) => head.append(new Node('link', { attributes: { rel, href } })),
    open: () => fire('click', {}, header.querySelector('button')),
  };
}

test('comic chapters do not get novel reader controls or request a novel catalog', async () => {
  const comic = await readerFixture({}, new Map(), `/comic/example_${BOOK}/${SECOND}`);
  assert.equal(comic.html.dataset.webnovelTagfilter, 'chapter');
  assert.equal(comic.body.querySelector('button'), null);
  await comic.key('ArrowRight');
  assert.deepEqual(comic.requests, []);
});

test('progress measures the current chapter when the page also holds other chapters', async () => {
  const reader = await readerFixture();
  const progress = reader.body.querySelector('.ss-reader-progress');
  reader.frame();
  assert.equal(progress.style.transform, 'scaleX(0)');
  reader.words.getBoundingClientRect = () => ({ top: -550, height: 2000 });
  reader.scroll();
  reader.frame();
  assert.equal(progress.style.transform, 'scaleX(0.5)');
});

test('arrows prefer WebNovel navigation links to loading a catalog', async () => {
  const reader = await readerFixture();
  reader.link('prev', `${ORIGIN}/book/${BOOK}/${FIRST}`);
  reader.link('next', `/book/${BOOK}/${THIRD}`);
  await reader.key('ArrowLeft');
  await reader.key('ArrowRight');
  assert.deepEqual(reader.assigned, [`${ORIGIN}/book/${BOOK}/${FIRST}`, `${ORIGIN}/book/${BOOK}/${THIRD}`]);
  assert.deepEqual(reader.requests, []);
});

test('arrows fall back to neighboring catalog chapters across volumes, rejecting unsafe native links', async () => {
  const reader = await readerFixture();
  reader.link('next', 'javascript:alert(1)');
  await reader.key('ArrowRight');
  await reader.key('ArrowLeft');
  assert.deepEqual(reader.assigned, [ORIGIN + path('the-last-train', THIRD), ORIGIN + path('the-first-gear', FIRST)]);
  assert.deepEqual(reader.requests, [`${ORIGIN}/book/${BOOK}/catalog`]);
});

test('font shortcuts default to 18, preserve rapid changes, and clamp both directions', async () => {
  const reader = await readerFixture();
  await Promise.all([reader.key('+', { shiftKey: true }), reader.key('=')]);
  assert.equal(reader.data.settings.readerFontSize, 20);
  await reader.setSettings({ readerFontSize: 47 });
  await Promise.all([reader.key('+'), reader.key('=')]);
  assert.equal(reader.data.settings.readerFontSize, 48);
  await reader.setSettings({ readerFontSize: 11 });
  await Promise.all([reader.key('-'), reader.key('-')]);
  assert.equal(reader.data.settings.readerFontSize, 10);
});

test('shortcuts do not steal keys from editing, composition, modifiers, or a modal', async () => {
  const reader = await readerFixture({ readerFontSize: 20 });
  const richText = new Node('div', { attributes: { contenteditable: '' } });
  const child = richText.appendChild(new Node('span'));
  await reader.key('+', { target: child });
  await reader.key('-', { target: new Node('textarea') });
  await reader.key('+', { isComposing: true });
  await reader.key('=', { ctrlKey: true });
  await reader.key('ArrowRight', { altKey: true });
  await reader.key('ArrowLeft', { shiftKey: true });
  await reader.open();
  await reader.key('+');
  assert.equal(reader.data.settings.readerFontSize, 20);
  assert.deepEqual(reader.assigned, []);
});

test('Contents groups catalog chapters, marks active and locked entries, and narrows results as you type', async () => {
  const session = new Map();
  const reader = await readerFixture({}, session);
  await reader.open();
  const dialog = reader.html.querySelector('dialog');
  const links = dialog.querySelectorAll('li a');
  const details = dialog.querySelectorAll('details');
  assert.deepEqual(details.map((item) => item.querySelector('summary span').textContent), ['Volume 1: The Workshop', 'Volume 2: The Station']);
  assert.deepEqual(details.map((item) => !!item.open), [true, false]);
  assert.deepEqual(links.map((item) => item.textContent), ['1The First Gear', '2A Second GearReading', '3The Last TrainLocked', '30Three Lights']);
  assert.equal(links[1].getAttribute('aria-current'), 'page');
  assert.equal(links[1].scrolledIntoView, true);

  const input = dialog.querySelector('input');
  input.value = '  lAsT  ';
  await reader.fire('input', {}, input);
  assert.deepEqual(links.map((link) => !!link.parentElement.hidden), [true, true, false, true]);
  assert.equal(details[1].open, true);
  assert.equal(dialog.querySelector('[role="status"]').textContent, '1 match');
  await reader.fire('keydown', { key: 'Enter', target: input }, dialog);
  assert.deepEqual(reader.assigned, [ORIGIN + path('the-last-train', THIRD)]);
  input.value = '3';
  await reader.fire('input', {}, input);
  assert.deepEqual(links.map((link) => !!link.parentElement.hidden), [true, true, false, true]);
  input.value = '999';
  await reader.fire('input', {}, input);
  assert.equal(dialog.querySelector('[role="status"]').textContent, '0 matches');
  assert.match(dialog.textContent, /No chapters match/);
  await reader.fire('keydown', { key: 'Escape' }, input);
  assert.equal(dialog.open, false);

  const anotherPage = await readerFixture({}, session);
  await anotherPage.open();
  assert.deepEqual(anotherPage.requests, []);
  assert.equal(anotherPage.html.querySelector('dialog').querySelectorAll('li a').length, 4);
});

test('the native side-rail contents button opens the StoryShelf Contents dialog instead', async () => {
  const reader = await readerFixture();
  const rail = reader.body.appendChild(new Node('div', { className: 'cha-tools' }));
  const native = rail.appendChild(new Node('a', { className: 'j_modal j_catalog', attributes: { href: '#modalCatalog' } }));
  const icon = native.appendChild(new Node('svg'));
  const event = await reader.fire('click', { target: icon }, reader.window);
  assert.equal(event.defaultPrevented, true);
  assert.equal(reader.html.querySelector('dialog').open, true);
  const other = await reader.fire('click', { target: rail.appendChild(new Node('a', { className: 'j_modal j_theme' })) }, reader.window);
  assert.equal(other.defaultPrevented, false);
});

test('Contents arrow keys focus matching chapters across volumes', async () => {
  const reader = await readerFixture();
  await reader.open();
  const dialog = reader.html.querySelector('dialog');
  const input = dialog.querySelector('input');
  const [first, second, third] = dialog.querySelectorAll('li a');
  let focused = input;
  for (const item of [first, second, third]) item.focus = () => { focused = item; };
  await reader.fire('keydown', { key: 'ArrowDown', target: focused }, dialog);
  assert.equal(focused, first);
  await reader.fire('keydown', { key: 'ArrowDown', target: focused }, dialog);
  assert.equal(focused, second);
  await reader.fire('keydown', { key: 'ArrowDown', target: focused }, dialog);
  assert.equal(focused, third);
  assert.equal(third.closest('details').open, true);
  await reader.fire('keydown', { key: 'ArrowUp', target: focused }, dialog);
  assert.equal(focused, second);
});
