const assert = require('node:assert/strict');
const test = require('node:test');
const { Element, gmStorage, loadSources } = require('./helpers/dom-fixture');
const flush = () => new Promise((resolve) => setImmediate(resolve));

function loadContentShell(browser = {}, readyState = 'complete') {
  const html = new Element('html');
  const events = new EventTarget();
  const document = {
    readyState,
    body: html.appendChild(new Element('body')),
    documentElement: html,
    createElement: (tag) => new Element(tag),
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: html.querySelector.bind(html),
    addEventListener: events.addEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
  };
  const context = {
    URL, queueMicrotask,
    location: { href: 'https://www.webnovel.com/stories/novel-fantasy' },
    document,
    history: {
      pushState(_state, _title, url) { context.location.href = new URL(url, context.location.href).href; },
      replaceState() {},
    },
    addEventListener() {},
    requestIdleCallback: queueMicrotask,
    ...gmStorage(),
    ...browser,
  };
  loadSources(context, ['route-gate.js', 'book-state.js', 'storage-adapter.js', 'content-script.js']);
  return context;
}

test('the runtime follows SPA navigation and pauses and resumes on storage changes', async () => {
  const shell = loadContentShell();
  const routes = [];
  shell.WebnovelExtensionOnRuntime((runtime) => routes.push(runtime?.route.kind ?? null));
  await flush();
  shell.history.pushState({}, '', '/library');
  await flush();
  shell.GM_setValue('settings', { enabled: false });
  assert.equal(shell.document.documentElement.dataset.webnovelTagfilter, undefined);
  shell.GM_setValue('settings', { enabled: true });
  await flush();
  assert.deepEqual(routes, ['list', 'library', null, 'library']);
  assert.equal(shell.document.documentElement.dataset.webnovelTagfilter, 'library');
});

test('DOM listeners ignore StoryShelf nodes and batch book changes once per frame', async () => {
  let mutate;
  const frames = [];
  const shell = loadContentShell({
    MutationObserver: class {
      constructor(callback) { mutate = callback; }
      observe() {}
    },
    requestAnimationFrame: (callback) => frames.push(callback),
  });
  class Node extends Element {
    nodeType = 1;
    matches(selector) {
      return selector.split(',').some((part) => {
        const id = part.match(/^\[id\^="([^"]+)"\]$/)?.[1];
        return id ? this.getAttribute('id')?.startsWith(id) : super.matches(part);
      });
    }
  }
  const link = (href = '/book/123') => new Node('a', { attributes: { href } });
  const card = (options) => {
    const node = new Node('article', options);
    node.appendChild(link());
    return node;
  };
  const change = (addedNodes = [], removedNodes = []) => mutate([{ addedNodes, removedNodes }]);
  const frame = () => frames.splice(0).forEach((callback) => callback());
  let calls = 0;
  shell.WebnovelExtensionOnDomChange(() => calls++);
  await flush();

  change([card({ className: 'foo webnovel-extension-chip' }), { nodeType: 3 }], [
    card({ attributes: { id: 'storyshelf-panel' } }),
    card({ attributes: { id: 'webnovel-extension-panel' } }),
  ]);
  frame();
  assert.equal(calls, 0);

  change([link()]);
  change([card(), card()]);
  change([], [card()]);
  assert.equal(calls, 0);
  frame();
  assert.equal(calls, 1);
  change([], [link('/comic/sample_456')]);
  frame();
  assert.equal(calls, 2);
  change([new Node('button', { className: 'j_add_to_library' })]);
  frame();
  assert.equal(calls, 3);
});

test('waits for DOMContentLoaded before classifying the route, publishing, or watching the page', async () => {
  let observed = 0;
  const originalPushState = () => {};
  const early = loadContentShell({
    history: { pushState: originalPushState, replaceState() {} },
    MutationObserver: class { observe() { observed++; } },
  }, 'loading');
  const routes = [];
  early.WebnovelExtensionOnRuntime((runtime) => routes.push(runtime.route.kind));
  early.WebnovelExtensionOnDomChange(() => {});
  await flush();
  assert.equal(early.history.pushState, originalPushState);
  assert.deepEqual(routes, []);
  assert.equal(observed, 0);
  early.document.dispatchEvent(new Event('DOMContentLoaded'));
  await flush();
  assert.deepEqual(routes, ['list']);
  assert.equal(observed, 1);
});
