const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const test = require('node:test');
const { Element, gmStorage } = require('./helpers/dom-fixture');

const root = path.join(__dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('build emits a valid document-start userscript that skips challenge pages', () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root, stdio: 'pipe' });
  const bundle = fs.readFileSync(path.join(root, 'dist', 'storyshelf.user.js'), 'utf8');

  const meta = bundle.slice(0, bundle.indexOf('// ==/UserScript=='));
  assert.ok(bundle.startsWith('// ==UserScript=='));
  assert.match(meta, new RegExp(`// @version\\s+${version.replace(/\./g, '\\.')}\\n`));
  assert.match(meta, /\/\/ @match\s+https:\/\/www\.webnovel\.com\/\*\n/);
  assert.match(meta, /\/\/ @match\s+https:\/\/m\.webnovel\.com\/\*\n/);
  assert.match(meta, /\/\/ @icon\s+data:image\/png;base64,/);
  assert.match(meta, /\/\/ @run-at\s+document-start\n/);
  for (const grant of ['GM_getValue', 'GM_setValue', 'GM_addValueChangeListener', 'GM_registerMenuCommand', 'unsafeWindow']) {
    assert.match(meta, new RegExp(`// @grant\\s+${grant}\\n`));
  }

  const script = new vm.Script(bundle, { filename: 'storyshelf.user.js' });
  const { html, css } = JSON.parse(bundle.match(/^globalThis\.StoryShelfPanelAssets = (.*);$/m)[1]);
  assert.ok(html.length < fs.statSync(path.join(root, 'src/settings-panel.html')).size);
  assert.ok(css.length < fs.statSync(path.join(root, 'src/settings-panel.css')).size);
  for (const file of fs.readdirSync(path.join(root, 'src')).filter((name) => name.endsWith('.js'))) {
    assert.ok(bundle.includes(`// ${file}\n`), `${file} is missing from the build`);
  }

  for (const marker of ['title', 'form', 'turnstile']) {
    const events = new EventTarget();
    const html = new Element('html');
    const document = {
      documentElement: html,
      readyState: 'loading',
      title: marker === 'title' ? 'Just a moment...' : '',
      getElementById: (id) => html.querySelector(`#${id}`),
      createElement: (tag) => new Element(tag),
      querySelector: html.querySelector.bind(html),
      addEventListener: events.addEventListener.bind(events),
    };
    const history = { pushState() {}, replaceState() {} };
    const { pushState } = history;
    script.runInNewContext({
      ...gmStorage(), document, history, URL, queueMicrotask,
      MutationObserver: class { observe() {} disconnect() {} },
      location: new URL('https://www.webnovel.com/stories'),
      addEventListener: () => assert.fail('challenge page received a runtime listener'),
      GM_registerMenuCommand: () => assert.fail('challenge page registered a menu command'),
    });
    if (marker === 'form') html.appendChild(new Element('form', { attributes: { id: 'challenge-form' } }));
    if (marker === 'turnstile') html.appendChild(new Element('div', { className: 'cf-turnstile' }));
    events.dispatchEvent(new Event('DOMContentLoaded'));
    assert.equal(html.querySelector('style,meta'), null, marker);
    assert.equal(html.className, '', marker);
    assert.equal(history.pushState, pushState, marker);
    assert.equal(html.dataset.webnovelTagfilter, undefined, marker);
  }
});
