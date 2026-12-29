const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, gmStorage, loadSources } = require('./helpers/dom-fixture');

const PREFIX = 'ss-library-';
const NATIVE = 'ss-native-library-';
const field = (node, key, value) => node.querySelectorAll('*').find((element) => element.dataset[key] === value);
const settle = () => new Promise(setImmediate);

class Node extends Element {
  listeners = {};
  hidden = false;
  get isConnected() { return this.tagName === 'HTML' || !!this.parentElement?.isConnected; }
  get href() { return this.getAttribute('href'); }
  set href(value) { this.setAttribute('href', value); }
  set src(value) { this.setAttribute('src', value); }
  get src() { return super.src; }
  addEventListener(name, listener) { (this.listeners[name] ??= []).push(listener); }
  dispatchEvent(event) { this.listeners[event.type]?.forEach((listener) => listener(event)); }
  emit(type) {
    for (let node = this; node; node = node.parentElement) node.dispatchEvent({ type, target: this });
  }
  set innerHTML(html) {
    this.content = { firstChild: new Node('svg', { className: html.match(/class="([^"]+)"/)?.[1] }) };
  }
  append(...nodes) {
    nodes.forEach((node) => this.appendChild(typeof node === 'string' ? new Node('#text', { text: node }) : node));
  }
  replaceChildren(...nodes) { this.textContent = ''; this.append(...nodes); }
  showModal() { this.open = true; }
  close() { this.open = false; this.emit('close'); }
}

// Minimal card structure from the anonymized native library sample.
function card(title, href, progress, { cover, updated = false } = {}) {
  const body = new Node('div', { className: 'm-book' });
  const link = new Node('a', { className: 'c_000', attributes: { href, title } });
  if (cover) {
    const thumb = link.appendChild(new Node('i', { className: 'g_thumb' }));
    thumb.appendChild(new Node('img', { dataset: { original: cover }, attributes: { src: 'data:image/gif;base64,' } }));
  }
  link.appendChild(new Node('h3', { text: title }));
  body.append(link, new Node('strong', { text: progress }));
  const item = new Node('li', { className: updated ? 'g_col _update' : 'g_col' });
  item.appendChild(body);
  return item;
}

function library(...cards) {
  const root = new Node('body');
  const list = root.appendChild(new Node('ul', { className: 'g_row lib-books' }));
  list.append(...cards);
  return root;
}

function setup({ books = {}, native = false, fetchedLibrary = new Node('body'), metadata = {}, lastSyncAt } = {}) {
  const html = new Node('html');
  const body = html.appendChild(new Node('body'));
  const document = Object.assign(new Node('document'), {
    body, documentElement: html,
    createElement: (tag) => new Node(tag),
    createTextNode: (text) => new Node('#text', { text }),
    getElementById: (id) => html.querySelectorAll('*').find((node) => node.id === id),
  });
  document.appendChild(html);
  const runtimeListeners = [];
  const runtime = (value) => runtimeListeners.forEach((listener) => listener(value));
  const requests = [];
  let domChange;
  const context = {
    ...gmStorage({ books, lastSyncAt }), document,
    CustomEvent: class { constructor(type) { this.type = type; } },
    DOMParser: class { parseFromString() { return typeof fetchedLibrary === 'function' ? fetchedLibrary() : fetchedLibrary; } },
    WebnovelExtensionOnRuntime(listener) { runtimeListeners.push(listener); },
    WebnovelExtensionOnDomChange(listener) { domChange = listener; return () => { domChange = null; }; },
    WebnovelExtensionAddStyle(id, css) {
      if (document.getElementById(id)) return;
      Object.assign(html.appendChild(new Node('style')), { id, textContent: css });
    },
  };
  const list = new Node('ul', { className: 'g_row lib-books' });
  if (native) body.append(new Node('h1', { text: 'My library' }), list);
  loadSources(context, ['book-state.js', 'storage-adapter.js']);
  context.WebnovelExtensionStorage = {
    ...context.WebnovelExtensionStorage,
    async request(url) {
      requests.push(url);
      if (url === '/library') return { ok: true, text: async () => '<library />' };
      const data = metadata[decodeURIComponent(url.split('/').at(-1))];
      const content = typeof data === 'function' ? await data() : data;
      return { ok: !!content, text: async () => content };
    },
  };
  loadSources(context, ['ui-kit.js', 'follow-refresh.js', 'library-sync.js', 'library-view.js', 'library-enhancer.js']);
  runtime({ route: { kind: native ? 'library' : 'list' } });
  return { body, list, context, storage: context.WebnovelExtensionStorage, domChange: () => domChange?.(), runtime, requests };
}

const titles = (list) => list.children.flatMap((item) => {
  const heading = !item.hidden && item.querySelector('h3');
  return heading ? [heading.textContent] : [];
});

test('automatic library sync imports progress, reconciles membership, and preserves local actions', async () => {
  const fetchedLibrary = library(
    card('Zebra Island', '/book/700001/810010', 'Progress 84/219', {
      cover: '//book-pic.webnovel.com/bookcover/700001?imageMogr2/thumbnail/150x', updated: true,
    }),
    card('Amber Lake', '/book/700002/810011', 'Progress 1,224/2,000'),
    card('Moonlit Road', '/book/700003/810012', ''),
  );
  fetchedLibrary.appendChild(new Node('a', { attributes: { href: '/book/700004' }, text: 'Recommended book' }));
  const { storage, requests, runtime } = setup({ fetchedLibrary, books: {
    700002: { title: 'Old title', chapter: 1300, totalChapters: 1900, mark: 'like', followed: true, readLater: true },
    700005: { title: 'Left the library', mark: 'block', inLibrary: true, readLater: true },
  } });
  await settle();
  const books = await storage.getBooks();
  assert.deepEqual(
    ['title', 'cover', 'chapter', 'totalChapters', 'freshChapters', 'inLibrary'].map((field) => books[700001][field]),
    ['Zebra Island', 'https://book-pic.webnovel.com/bookcover/700001?imageMogr2/thumbnail/150x', 84, 219, 135, true],
  );
  assert.deepEqual(
    ['title', 'chapter', 'totalChapters', 'mark', 'followed', 'readLater', 'inLibrary'].map((field) => books[700002][field]),
    ['Amber Lake', 1224, 2000, 'like', true, true, true],
  );
  assert.equal(books[700003].inLibrary, true);
  assert.equal(books[700003].chapter, null);
  assert.equal(books[700004], undefined);
  assert.equal(books[700005].inLibrary, false);
  assert.equal(books[700005].mark, 'block');
  assert.equal(books[700005].readLater, true);
  assert.ok(await storage.get('lastSyncAt') > 0);
  runtime({ route: { kind: 'reader' } });
  await settle();
  assert.deepEqual(requests.filter((url) => url === '/library'), ['/library']);
  await storage.set('lastSyncAt', Date.now() - 60 * 60 * 1000);
  runtime({ route: { kind: 'reader' } });
  await settle();
  assert.deepEqual(requests.filter((url) => url === '/library'), ['/library', '/library']);
});

test('an unrecognized library response leaves membership intact; a valid empty list clears it', async () => {
  let fetchedLibrary = new Node('body', { text: 'Please sign in' });
  const { storage, context } = setup({
    lastSyncAt: Date.now(),
    books: { 700001: { title: 'Zebra Island', mark: 'like', inLibrary: true } },
    fetchedLibrary: () => fetchedLibrary,
  });
  await context.WebnovelExtensionLibrarySync.sync();
  assert.equal((await storage.getBooks())[700001].inLibrary, true);
  fetchedLibrary = library();
  await context.WebnovelExtensionLibrarySync.sync();
  const book = (await storage.getBooks())[700001];
  assert.equal(book.inLibrary, false);
  assert.equal(book.mark, 'like');
});

test('native library tools handle new cards, filters, sorting, clear, and progress', async () => {
  const { body, list, storage, domChange, runtime } = setup({ native: true, books: {
    gamma: { mark: 'like', chapter: 9 },
    beta: { chapter: 4, freshChapters: 1 },
  } });
  const gamma = card('Gamma story', '/book/gamma', 'Chapter 2 of 10');
  gamma.querySelector('.m-book').appendChild(new Node('a', { attributes: { href: '/book/gamma/chapter-three_100003' } }));
  const sentinel = new Node('li', { text: 'Loading more books' });
  list.append(gamma, card('Alpha story', '/book/alpha/11', '10/10'), card('Beta story', '/book/beta/5', '4/12', { updated: true }), sentinel);
  domChange();
  await settle();
  const toolbar = body.querySelector(`.${NATIVE}tools`);
  const meter = gamma.querySelector('.ss-meter');
  assert.equal(meter.getAttribute('aria-valuenow'), '2');
  assert.equal(meter.querySelector('span').style.width, '20%');
  assert.equal(gamma.querySelector(`.${NATIVE}progress`).textContent, 'Chapter 2 of 10');
  assert.equal(gamma.querySelector(`.${NATIVE}continue`).href, '/book/gamma/chapter-three_100003');
  assert.equal(list.children.find((item) => item.querySelector('h3')?.textContent === 'Alpha story')
    .querySelector('.ss-meter').dataset.done, 'true');
  const saved = await storage.getBooks();
  assert.equal(saved.gamma.chapter, 2);
  assert.equal(saved.alpha.inLibrary, true);
  assert.equal(saved.alpha.title, 'Alpha story');
  assert.equal(toolbar.querySelector('[role="status"]').textContent, '3 books');
  assert.deepEqual(titles(list), ['Gamma story', 'Alpha story', 'Beta story']);
  for (const [filter, visible] of [
    ['progress', ['Gamma story', 'Beta story']], ['finished', ['Alpha story']], ['liked', ['Gamma story']],
  ]) {
    const button = field(toolbar, 'libraryFilter', filter);
    button.emit('click');
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(titles(list), visible);
  }
  field(toolbar, 'libraryFilter', 'all').emit('click');
  const search = field(toolbar, 'libraryField', 'query');
  search.value = ' alpha ';
  search.emit('input');
  assert.deepEqual(titles(list), ['Alpha story']);
  field(toolbar, 'libraryAction', 'clear').emit('click');
  assert.equal(search.value, '');
  const sort = field(toolbar, 'libraryField', 'sort');
  assert.equal(sort.children[0].textContent, 'Library order');
  for (const [mode, visible] of [
    ['title', ['Alpha story', 'Beta story', 'Gamma story']],
    ['new', ['Beta story', 'Alpha story', 'Gamma story']],
    ['left', ['Alpha story', 'Beta story', 'Gamma story']],
    ['progress', ['Alpha story', 'Beta story', 'Gamma story']],
  ]) {
    sort.value = mode;
    sort.emit('change');
    assert.deepEqual(titles(list), visible);
  }
  assert.equal(list.children.at(-1), sentinel);
  list.insertBefore(card('Delta story', '/book/delta/9', '8/10'), sentinel);
  domChange();
  assert.equal(gamma.querySelector('.ss-meter'), meter);
  assert.deepEqual(titles(list), ['Alpha story', 'Delta story', 'Beta story', 'Gamma story']);
  const writes = () => [list, ...list.querySelectorAll('*'), ...toolbar.querySelectorAll('*')].reduce((sum, node) => sum + node.writes, 0);
  const before = writes();
  domChange();
  sort.emit('change');
  assert.equal(writes(), before);
  field(toolbar, 'libraryAction', 'clear').emit('click');
  assert.equal(sort.value, 'library');
  assert.deepEqual(titles(list), ['Gamma story', 'Alpha story', 'Beta story', 'Delta story']);
  const entry = body.querySelector(`.${NATIVE}entry`);
  entry.emit('click');
  await settle();
  assert.equal(body.querySelector('dialog').open, true);
  runtime({ route: { kind: 'list' } });
  assert.equal(body.querySelector(`.${NATIVE}tools`), null);
  assert.equal(body.querySelector(`.${NATIVE}entry`), null);
  assert.equal(gamma.querySelector('.ss-meter'), null);
});

test('the in-progress filter excludes unread books and leaves them in All', async () => {
  const { body, list, domChange } = setup({ native: true });
  list.append(card('Unread', '/book/unread', '0/10'), card('Started', '/book/started', '3/10'));
  domChange();
  await settle();
  const toolbar = body.querySelector(`.${NATIVE}tools`);
  field(toolbar, 'libraryFilter', 'progress').emit('click');
  assert.deepEqual(titles(list), ['Started']);
  field(toolbar, 'libraryFilter', 'all').emit('click');
  assert.deepEqual(titles(list), ['Unread', 'Started']);
});

test('native library covers show a ribbon only for following, liked or read later', async () => {
  const { list, domChange } = setup({ native: true, books: {
    liked: { title: 'Liked', chapter: 3, mark: 'like' },
    plain: { title: 'Plain', chapter: 3 },
  } });
  list.append(card('Liked', '/book/liked', '3/10', { cover: '//c/1' }), card('Plain', '/book/plain', '3/10', { cover: '//c/2' }));
  domChange();
  await settle();
  await settle();
  const [liked, plain] = list.children.map((item) => item.querySelector('.ss-ribbon'));
  assert.equal(liked?.dataset.kind, 'like');
  assert.equal(plain, null);
});

test('Read later lists saved library books and read-later books that are not in the WebNovel library', async () => {
  const { body, list, storage, context, domChange } = setup({ native: true, books: {
    alpha: { readLater: true },
    elsewhere: { title: 'Saved elsewhere', readLater: true, cover: 'https://book-pic.webnovel.com/bookcover/elsewhere' },
    liked: { title: 'Only liked', mark: 'like' },
  } });
  list.append(card('Alpha story', '/book/alpha/11', '1/10'), card('Beta story', '/book/beta/5', '4/12'));
  domChange();
  await settle();
  const toolbar = body.querySelector(`.${NATIVE}tools`);
  const status = toolbar.querySelector('[role="status"]');
  assert.deepEqual(titles(list), ['Alpha story', 'Beta story']);
  assert.equal(status.textContent, '2 books');
  const later = field(toolbar, 'libraryFilter', 'later');
  assert.equal(later.querySelector('span').textContent, '2');
  later.emit('click');
  assert.deepEqual(titles(list), ['Alpha story', 'Saved elsewhere']);
  assert.equal(status.textContent, '2 books');
  const extra = list.children.find((item) => item.querySelector('h3')?.textContent === 'Saved elsewhere');
  assert.equal(extra.querySelector(`.${NATIVE}continue`).href, '/book/elsewhere');
  assert.equal(extra.querySelector('.ss-meter') !== null, true);

  field(toolbar, 'libraryFilter', 'all').emit('click');
  assert.deepEqual(titles(list), ['Alpha story', 'Beta story']);
  field(toolbar, 'libraryFilter', 'later').emit('click');
  list.append(card('Saved elsewhere', '/book/elsewhere/7', '3/9'));
  domChange();
  await settle();
  assert.equal(list.children.filter((item) => item.querySelector('h3')?.textContent === 'Saved elsewhere').length, 1);
  assert.deepEqual(titles(list), ['Alpha story', 'Saved elsewhere']);

  const books = await storage.getBooks();
  await storage.setBooks({ ...books, alpha: { ...books.alpha, readLater: false } });
  context.document.dispatchEvent({ type: 'webnovel-extension-books-changed' });
  await settle();
  assert.deepEqual(titles(list), ['Saved elsewhere']);
  assert.equal(later.querySelector('span').textContent, '1');
});

test('native Title A–Z uses the displayed title rather than id or insertion order', () => {
  const { body, list, domChange } = setup({ native: true });
  list.append(card('Zebra', '/book/100001/900010', '2/10'),
    card('éclair', '/book/100002/900011', '1/10'), card('apple', '/book/100003/900013', '3/10'));
  domChange();
  assert.deepEqual(titles(list), ['Zebra', 'éclair', 'apple']);
  const sort = field(body, 'libraryField', 'sort');
  sort.value = 'title';
  sort.emit('change');
  assert.deepEqual(titles(list), ['apple', 'éclair', 'Zebra']);
});

test('an updated library book counts every chapter left to read', async () => {
  const { list, storage, domChange } = setup({ native: true, lastSyncAt: Date.now(), books: {
    700001: { chapter: 89, totalChapters: 95, freshChapters: 1, inLibrary: true },
    700003: { chapter: 90, totalChapters: 95, followed: true, freshChapters: 6, inLibrary: true },
  } });
  const behind = card('Behind', '/book/700001', '89/95', { updated: true });
  const caughtUp = card('Caught up', '/book/700002', '95/95', { updated: true });
  const followed = card('Followed', '/book/700003', '93/95');
  const unknown = card('Unknown total', '/book/700004', '', { updated: true });
  list.append(behind, caughtUp, followed, unknown);
  domChange();
  await settle();
  const badge = (item) => item.querySelector('.ss-badge--accent')?.textContent;
  assert.equal(badge(behind), '6 new chapters');
  assert.equal(badge(caughtUp), undefined);
  assert.equal(caughtUp.querySelector(`.${NATIVE}continue`).textContent, 'Continue reading');
  assert.equal(badge(followed), '2 new chapters');
  assert.equal(badge(unknown), '1 new chapter');
  const books = await storage.getBooks();
  assert.deepEqual([700001, 700002, 700003, 700004].map((id) => books[id].freshChapters), [6, 0, 2, 1]);
});

test('checking followed books updates native badges, links, and the status', async () => {
  const { body, list, storage, domChange } = setup({ native: true,
    books: { gamma: { followed: true, totalChapters: 1000 } },
    metadata: { gamma: '<strong><span>1,003 Chapters</span></strong>' },
  });
  const gamma = card('Gamma', '/book/gamma/3', '2/1,000');
  list.appendChild(gamma);
  domChange();
  await settle();
  const check = field(body, 'libraryAction', 'check-follow');
  check.emit('click');
  await settle();
  assert.equal(check.textContent, 'Check for new chapters');
  assert.equal((await storage.getBooks()).gamma.totalChapters, 1003);
  assert.equal(gamma.querySelector('.ss-badge--accent').textContent, '3 new chapters');
  assert.equal(gamma.querySelector(`.${NATIVE}continue`).textContent, 'Read new chapters');
  assert.equal(gamma.querySelector(`.${NATIVE}progress`).textContent, 'Chapter 2 of 1003');
  assert.match(body.querySelector('[data-follow-status]').textContent, /1 book with new chapters/);
});

test('automatic book details do not consume the next follow check’s chapter count', async () => {
  const { body, storage, context } = setup({
    books: { gamma: { title: 'A followed novel', followed: true, chapter: 5, totalChapters: 100 } },
    metadata: { gamma: '<meta property="og:author" content="New writer"><script>var book={totalChapterNum:103}</script>' },
  });
  await context.StoryShelfLibrary.open();
  await settle();
  assert.equal(body.querySelector(`.${PREFIX}author`).textContent, 'New writer');
  assert.equal(body.querySelector(`.${PREFIX}progress`).textContent, 'Chapter 5 of 100');
  await context.WebnovelExtensionFollowRefresh.check();
  assert.equal((await storage.getBooks()).gamma.freshChapters, 3);
});

test('a failed follow check says to retry without changing saved progress', async () => {
  const { body, list, storage, domChange, context } = setup({ native: true,
    books: { gamma: { followed: true, chapter: 2, totalChapters: 1000 } },
    metadata: { gamma: '<title>Log in - WebNovel</title>' },
  });
  list.appendChild(card('Gamma', '/book/gamma/3', '2/1,000'));
  domChange();
  await settle();
  const refresh = context.WebnovelExtensionFollowRefresh;
  const checks = await Promise.all([refresh.check(), refresh.check()]);
  assert.deepEqual(checks.map(({ checked, found }) => [checked, found]), [[1, 0], [1, 0]]);
  assert.equal((await storage.getBooks()).gamma.totalChapters, 1000);
  assert.equal(body.querySelector('[data-follow-status]').textContent, 'Could not check 1 book. Try again.');
});

test('library cards per row is picked from the library bar and dialog and follows saved changes', async () => {
  const { body, list, storage, domChange, runtime, context } = setup({ native: true });
  list.append(card('Alpha story', '/book/alpha/11', '10/10'));
  domChange();
  await settle();
  const picker = field(body.querySelector(`.${NATIVE}tools`), 'libraryField', 'columns');
  assert.equal(picker.value, '0');
  picker.value = '7';
  picker.emit('change');
  await settle();
  assert.equal((await storage.getSettings()).libraryColumns, 7);
  runtime({ route: { kind: 'library' }, settings: { libraryColumns: 3 } });
  assert.equal(picker.value, '3');
  context.StoryShelfLibrary.open();
  await settle();
  const dialogPicker = field(body.querySelector('dialog'), 'libraryField', 'columns');
  assert.equal(dialogPicker.value, '7');
  dialogPicker.value = '4';
  dialogPicker.emit('change');
  await settle();
  assert.equal((await storage.getSettings()).libraryColumns, 4);
});

test('clicking the backdrop closes the library dialog; clicking inside it does not', async () => {
  const { body, context } = setup();
  context.StoryShelfLibrary.open();
  await settle();
  const dialog = body.querySelector('dialog');
  dialog.getBoundingClientRect = () => ({ left: 10, right: 500, top: 10, bottom: 500 });
  dialog.dispatchEvent({ type: 'click', target: dialog, clientX: 100, clientY: 100 });
  assert.equal(dialog.open, true);
  dialog.dispatchEvent({ type: 'click', target: dialog, clientX: 2, clientY: 100 });
  assert.equal(dialog.open, false);
});

test('library dialog keeps saved progress and supports tabs, marks, following and removal', async () => {
  const fetchedLibrary = library(card('123456', '/book/Novel_123456', 'Progress 37/80'));
  fetchedLibrary.appendChild(new Node('a', { attributes: { href: '/book/unknown' }, text: '1,224 Chapters' }));
  const { body, context, storage } = setup({ fetchedLibrary, books: {
    '123456': { mark: 'like', title: '123456', chapter: 42, totalChapters: 80 },
    unknown: { mark: 'dislike', title: 'Unknown total', chapter: 7, totalChapters: 0 },
    blocked: { mark: 'block', title: 'Blocked book' },
    unread: { title: 'Not started', totalChapters: 40, followed: true },
  }, metadata: { '123456': `<!doctype html><html><head>
    <title>Shadow &amp; Flame - Author - WebNovel</title>
    <meta content="Shadow &amp; Flame - WebNovel" property="og:title">
    <meta property="og:image" content="//book-pic.webnovel.com/bookcover/123456.jpg">
    <meta property="og:author" content="Writer &amp; Friend">
    </head><body><header><button>SIGN IN</button></header>
    <script>window.__NUXT__={"bookId":"123456","totalChapterNum":100}</script></body></html>` } });
  assert.equal(body.querySelector(`.${NATIVE}entry`), null);
  context.StoryShelfLibrary.open();
  await settle();
  const dialog = body.querySelector('dialog');
  const cards = () => dialog.querySelectorAll(`.${PREFIX}card`);
  const read = field(dialog, 'id', '123456');
  assert.equal(read.querySelector(`.${PREFIX}title`).textContent, 'Shadow & Flame');
  assert.equal(read.querySelector(`.${PREFIX}author`).textContent, 'Writer & Friend');
  assert.equal(read.querySelector(`.${PREFIX}progress`).textContent, 'Chapter 37 of 100');
  assert.equal(read.querySelector('.ss-meter span').style.width, '37%');
  assert.equal(read.querySelector('img').src, 'https://book-pic.webnovel.com/bookcover/123456.jpg');
  read.querySelector('img').onerror();
  assert.equal(read.querySelector('img').src, 'https://book-pic.webnovel.com/bookcover/123456?imageMogr2/thumbnail/300');
  const unknown = field(dialog, 'id', 'unknown');
  assert.equal(unknown.querySelector('.ss-meter span').style.width, '0%');
  assert.equal(unknown.querySelector(`.${PREFIX}progress`).textContent, 'Chapter 7');
  assert.equal(unknown.querySelector('[role="progressbar"]').getAttribute('aria-valuetext'), 'Chapter 7; total chapters unknown');
  const unread = field(dialog, 'id', 'unread');
  assert.equal(unread.querySelector(`.${PREFIX}progress`).textContent, 'Chapter 0 of 40');
  assert.equal(unread.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '0');
  field(unread, 'action', 'follow').emit('click');
  await settle();
  assert.equal((await storage.getBooks()).unread, undefined);
  for (const [view, ids] of [
    ['reading', ['123456', 'unknown']], ['liked', ['123456']], ['disliked', ['unknown']],
    ['blocked', ['blocked']], ['follow', []],
  ]) {
    field(dialog, 'view', view).emit('click');
    assert.deepEqual(cards().map((item) => item.dataset.id), ids);
  }
  field(dialog, 'view', 'liked').emit('click');
  assert.equal(field(cards()[0], 'mark', 'like').getAttribute('aria-pressed'), 'true');
  field(cards()[0], 'mark', 'dislike').emit('click');
  await settle();
  assert.equal((await storage.getBooks())['123456'].mark, 'dislike');
  field(dialog, 'view', 'disliked').emit('click');
  field(field(dialog, 'id', '123456'), 'action', 'follow').emit('click');
  await settle();
  field(dialog, 'view', 'follow').emit('click');
  assert.deepEqual(cards().map((item) => item.dataset.id), ['123456']);
  const more = field(cards()[0], 'action', 'more');
  const remove = field(cards()[0], 'action', 'remove');
  assert.equal(remove.parentElement.hidden, true);
  more.emit('click');
  assert.equal(more.getAttribute('aria-expanded'), 'true');
  assert.equal(remove.parentElement.hidden, false);
  remove.emit('click');
  await settle();
  assert.equal((await storage.getBooks())['123456'], undefined);
  field(dialog, 'action', 'close-library').emit('click');
  assert.equal(body.querySelector('dialog'), null);
});

test('a saved comic opens its comic page and checks that page for new chapters', async () => {
  const comicPath = '/comic/moonlit-road_700001';
  const { body, context, storage, requests } = setup({
    books: { 700001: { title: 'Moonlit Road', author: 'A Writer', comicPath, followed: true, totalChapters: 10 } },
    metadata: { 'moonlit-road_700001': '<title>Moonlit Road</title><span>12 Chapters</span>' },
  });
  await context.StoryShelfLibrary.open();
  assert.equal(body.querySelector(`.${PREFIX}book`).href, `https://www.webnovel.com${comicPath}`);
  await context.WebnovelExtensionFollowRefresh.check();
  assert.ok(requests.includes(comicPath));
  assert.equal((await storage.getBooks())[700001].freshChapters, 2);
});

test('read-later toggles save books and keep the tab count current', async () => {
  const { body, context, storage } = setup({ books: {
    saved: { title: 'Saved story', readLater: true, author: 'A Writer', totalChapters: 10 },
    liked: { title: 'Liked story', mark: 'like', author: 'A Writer', totalChapters: 10 },
  } });
  await context.StoryShelfLibrary.open();
  const dialog = body.querySelector('dialog');
  const readLater = field(dialog, 'view', 'read-later');
  const liked = field(dialog, 'id', 'liked');
  const titles = () => dialog.querySelectorAll(`.${PREFIX}title`).map((title) => title.textContent);
  assert.equal(readLater.textContent, 'Read later 1');
  field(liked, 'action', 'read-later').emit('click');
  await settle();
  assert.equal((await storage.getBooks()).liked.readLater, true);
  readLater.emit('click');
  assert.equal(readLater.textContent, 'Read later 2');
  assert.equal(field(liked, 'action', 'read-later').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(titles().sort(), ['Liked story', 'Saved story']);
  field(field(dialog, 'id', 'saved'), 'action', 'read-later').emit('click');
  await settle();
  assert.equal((await storage.getBooks()).saved, undefined);
  assert.equal(readLater.textContent, 'Read later 1');
  assert.deepEqual(titles(), ['Liked story']);
});

test('the empty dialog can import and filter the WebNovel library', async () => {
  let fetchedLibrary = library();
  const { body, context } = setup({ fetchedLibrary: () => fetchedLibrary, lastSyncAt: Date.now() });
  await context.StoryShelfLibrary.open();
  const dialog = body.querySelector('dialog');
  const importBooks = field(dialog, 'action', 'import');
  assert.equal(importBooks.textContent, 'Import from WebNovel library');
  assert.equal(importBooks.hidden, false);
  fetchedLibrary = library(card('Jade City', '/book/700006/810016', 'Progress 2/10'));
  importBooks.emit('click');
  assert.match(dialog.textContent, /Importing WebNovel library/);
  await settle();
  const native = field(dialog, 'view', 'webnovel');
  assert.match(native.textContent, /WebNovel.*1/);
  native.emit('click');
  assert.equal(dialog.querySelector(`.${PREFIX}title`).textContent, 'Jade City');
  assert.equal(importBooks.hidden, true);
});

test('an unavailable title stays Untitled and can be retried', async () => {
  const id = '22546173605953305';
  const metadata = { [id]: '<title>Sign in - WebNovel</title>' };
  const { body, context } = setup({ books: { [id]: { mark: 'like', title: id, totalChapters: 0 } }, metadata });
  context.StoryShelfLibrary.open();
  await settle();
  assert.equal(body.querySelector(`.${PREFIX}title`).textContent, 'Untitled');
  assert.equal(body.querySelector(`.${PREFIX}progress`).textContent, 'Chapter 0');
  metadata[id] = '<title>夜の物語 [EN] - Author - WebNovel</title><button>Sign in</button><script>var book={totalChapterNum:120}</script>';
  field(body, 'action', 'retry').emit('click');
  await settle();
  assert.equal(body.querySelector(`.${PREFIX}title`).textContent, '夜の物語 [EN]');
  assert.equal(body.querySelector(`.${PREFIX}progress`).textContent, 'Chapter 0 of 120');
});

test('a failed author lookup leaves known book details visible and retryable', async () => {
  const metadata = { gamma: '<title>Sign in - WebNovel</title>' };
  const { body, context } = setup({ books: { gamma: { title: 'A known novel', totalChapters: 100 } }, metadata });
  await context.StoryShelfLibrary.open();
  await settle();
  assert.equal(body.querySelector(`.${PREFIX}title`).textContent, 'A known novel');
  const retry = field(body, 'action', 'retry');
  assert.equal(retry.hidden, false);
  metadata.gamma = '<meta property="og:author" content="Known writer">';
  retry.emit('click');
  await settle();
  assert.equal(body.querySelector(`.${PREFIX}author`).textContent, 'Known writer');
  assert.equal(retry.hidden, true);
});

test('library dialog searches titles and authors within the active tab and sorts results', async () => {
  const { body, context } = setup({ books: {
    'alpha-id': { title: 'Alpha', author: 'Same author', chapter: 1, totalChapters: 20, lastReadAt: 100, mark: 'like' },
    'beta-id': { title: 'Beta', author: 'Same author', chapter: 8, totalChapters: 10, lastReadAt: 200, freshChapters: 2, mark: 'like' },
    'gamma-id': { title: 'Gamma', author: 'Different author', chapter: 5, totalChapters: 10, lastReadAt: 300, freshChapters: 4 },
    'delta-id': { title: 'Delta', author: 'Same author', chapter: 4, totalChapters: 5, lastReadAt: 50, freshChapters: 5 },
  } });
  const opened = context.StoryShelfLibrary.open();
  const dialog = body.querySelector('dialog');
  assert.equal(dialog.querySelector('[aria-busy="true"]').getAttribute('aria-busy'), 'true');
  await opened;
  const result = () => dialog.querySelectorAll(`.${PREFIX}title`).map((link) => link.textContent);
  assert.deepEqual(result(), ['Gamma', 'Beta', 'Alpha', 'Delta']);
  assert.equal(field(dialog, 'view', 'liked').textContent, 'Liked 2');
  const search = field(dialog, 'libraryField', 'query');
  search.value = ' SAME author ';
  search.emit('input');
  assert.deepEqual(result(), ['Beta', 'Alpha', 'Delta']);
  const sort = field(dialog, 'libraryField', 'sort');
  for (const [mode, expected] of [
    ['title', ['Alpha', 'Beta', 'Delta']],
    ['progress', ['Beta', 'Delta', 'Alpha']],
    ['new', ['Delta', 'Beta', 'Alpha']],
  ]) {
    sort.value = mode;
    sort.emit('change');
    assert.deepEqual(result(), expected);
  }
  field(dialog, 'view', 'liked').emit('click');
  assert.deepEqual(result(), ['Beta', 'Alpha']);
  search.value = 'delta';
  search.emit('input');
  assert.deepEqual(result(), []);
  assert.match(dialog.textContent, /Clear the search/);
});

test('books receive metadata in bounded concurrent batches', async () => {
  let active = 0, peak = 0;
  const books = {}, metadata = {};
  for (let i = 0; i < 7; i++) {
    const id = String(123456 + i);
    books[id] = { mark: 'like', title: id };
    metadata[id] = async () => {
      peak = Math.max(peak, ++active);
      await settle();
      active--;
      return `<title>Novel ${i} - Writer - WebNovel</title><script>var book={totalChapterNum:120}</script>`;
    };
  }
  const { body, context } = setup({ books, metadata });
  await context.StoryShelfLibrary.open();
  for (let i = 0; i < 3; i++) await settle();
  assert.ok(peak > 1 && peak <= 4);
  assert.deepEqual(body.querySelectorAll(`.${PREFIX}title`).map((node) => node.textContent).sort(),
    Array.from({ length: 7 }, (_, i) => `Novel ${i}`));
});
