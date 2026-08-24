const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceRoot = path.join(__dirname, '..', '..', 'src');

function classTokens(element) {
  return String(element.className || '').split(/\s+/).filter(Boolean);
}

function matchesSimple(element, selector) {
  const simple = selector.trim();
  if (!simple || simple === '*') return true;
  if (simple === 'a[href*="/book/"]') {
    return element.tagName === 'A' && (element.getAttribute('href') || '').includes('/book/');
  }
  if (simple === 'a[href*="/tags/"]' || simple === 'a[href*="/tag/"]') {
    return element.tagName === 'A' && /\/tags?\//i.test(element.getAttribute('href') || '');
  }
  if (/^(h[1-3]|li|ul|ol|img|article|section|body)$/.test(simple)) {
    return element.tagName === simple.toUpperCase();
  }
  if (simple.startsWith('.')) return classTokens(element).includes(simple.slice(1));
  if (simple === '[data-report-dt="cbid"]') return element.getAttribute('data-report-dt') === 'cbid';
  const classMatch = simple.match(/\[class\*=["']([^"']+)["']\]/);
  if (classMatch) return String(element.className || '').toLowerCase().includes(classMatch[1].toLowerCase());
  if (simple === 'li[class*="g_col"]') {
    return element.tagName === 'LI' && String(element.className || '').includes('g_col');
  }
  if (simple === 'section.g_hr') {
    return element.tagName === 'SECTION' && classTokens(element).includes('g_hr');
  }
  if (simple === 'section.df.g_hr') {
    return element.tagName === 'SECTION' && classTokens(element).includes('df') && classTokens(element).includes('g_hr');
  }
  return false;
}

function matchesSelector(element, selector) {
  const parts = selector.trim().split(/\s+/);
  if (parts.length === 1) return matchesSimple(element, parts[0]);
  if (!matchesSimple(element, parts.at(-1))) return false;
  let ancestor = element.parentElement;
  for (let index = parts.length - 2; index >= 0; index -= 1) {
    while (ancestor && !matchesSimple(ancestor, parts[index])) ancestor = ancestor.parentElement;
    if (!ancestor) return false;
    ancestor = ancestor.parentElement;
  }
  return true;
}

class Element {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.className = options.className || '';
    this.attributes = { ...(options.attributes || {}) };
    this.style = { display: options.display || '' };
    this.dataset = { ...(options.dataset || {}) };
    this.parentElement = null;
    this.children = [];
    this.ownText = options.text || '';
    this.width = options.width || 260;
    this.height = options.height || 180;
  }

  appendChild(child) {
    if (child.parentElement) {
      child.parentElement.children = child.parentElement.children.filter((item) => item !== child);
    }
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  get textContent() {
    return this.ownText + this.children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this.ownText = String(value);
    this.children = [];
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  matches(selector) {
    return selector.split(',').some((part) => matchesSelector(this, part));
  }

  querySelectorAll(selector) {
    const matches = [];
    const visit = (element) => {
      if (element.matches(selector)) matches.push(element);
      element.children.forEach(visit);
    };
    this.children.forEach(visit);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    let element = this;
    while (element) {
      if (element.matches(selector)) return element;
      element = element.parentElement;
    }
    return null;
  }

  getBoundingClientRect() {
    return { width: this.width, height: this.height };
  }
}

function loadSource(context, file, options = {}) {
  const source = fs.readFileSync(path.join(sourceRoot, file), 'utf8');
  vm.runInNewContext(source, context, { filename: file, ...options });
}

function loadSources(context, files, options = {}) {
  files.forEach((file) => loadSource(context, file, options));
}

module.exports = { Element, loadSource, loadSources };
