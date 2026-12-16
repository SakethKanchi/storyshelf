#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const { version, description } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const repo = 'https://github.com/SakethKanchi/storyshelf';
const installUrl = `${repo}/releases/latest/download/storyshelf.user.js`;

// Only the shared state and theme run before DOMContentLoaded.
const early = [
  'route-gate.js',
  'book-state.js',
  'storage-adapter.js',
  'content-script.js',
];
const theme = ['ui-kit.js', 'site-theme.js'];
const features = [
  'book-detail.js',
  'page-layouts.js',
  'filter-rules.js',
  'list-filter.js',
  'filter-bar.js',
  'mark-controls.js',
  'progress-tracker.js',
  'follow-refresh.js',
  'library-sync.js',
  'library-enhancer.js',
  'library-view.js',
  'reader-style.js',
  'reader-tools.js',
  'settings-panel.js',
];

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const icon = fs.readFileSync(path.join(root, 'icons', 'icon-48.png')).toString('base64');

const header = [
  '// ==UserScript==',
  '// @name         StoryShelf',
  `// @namespace    ${repo}`,
  `// @version      ${version}`,
  `// @description  ${description}`,
  '// @author       sakethkanchi',
  `// @homepageURL  ${repo}`,
  `// @updateURL    ${installUrl}`,
  `// @downloadURL  ${installUrl}`,
  `// @icon         data:image/png;base64,${icon}`,
  '// @match        https://www.webnovel.com/*',
  '// @match        https://m.webnovel.com/*',
  '// @grant        GM_getValue',
  '// @grant        GM_setValue',
  '// @grant        GM_addValueChangeListener',
  '// @grant        GM_registerMenuCommand',
  '// @grant        unsafeWindow',
  '// @run-at       document-start',
  '// @inject-into  content',
  '// @noframes',
  '// ==/UserScript==',
].join('\n');

// shortcut: compact panel formatting only; use parsers if the assets need whitespace-sensitive blocks.
const html = read('src/settings-panel.html')
  .replace(/^[ \t]*<!--(?:(?!-->)[\s\S])*-->[ \t]*$/gm, '')
  .replace(/>(?:[ \t]*\r?\n)+[ \t]*(?=<)/g, '> ').trim();
const css = read('src/settings-panel.css')
  .replace(/^[ \t]*\/\*(?:(?!\*\/)[\s\S])*\*\/[ \t]*$/gm, '')
  .replace(/([;{},])(?:[ \t]*\r?\n)+[ \t]*/g, '$1').trim();

const assets = `globalThis.StoryShelfPanelAssets = ${JSON.stringify({ html, css })};`;

const sources = (files) => files.map((file) => `// ${file}\n${read(path.join('src', file))}`);
const bundle = [
  header,
  '(() => {',
  'if (globalThis.__WEBNOVEL_TAGFILTER_EXTENSION_BOOTED__) return;',
  ...sources(early),
  'if (!globalThis.WebnovelExtensionOnReady) return;',
  ...sources(theme),
  'globalThis.WebnovelExtensionOnReady(() => {',
  assets,
  ...sources(features),
  '});',
  '})();',
].join('\n\n');

const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'storyshelf.user.js'), bundle);
console.log(`Built dist/storyshelf.user.js (StoryShelf ${version})`);
