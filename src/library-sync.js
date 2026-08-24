(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  if (!state) return;

  const PROGRESS_ATTRIBUTES = [
    'data-read-chapter',
    'data-last-read-chapter',
    'data-progress-chapter',
    'data-chapter-number',
    'data-chapter',
  ];

  function numberFrom(value) {
    const match = String(value || '').match(/\d[\d,]*/);
    if (!match) return null;
    const number = Number(match[0].replace(/,/g, ''));
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function progressFromText(value) {
    const text = String(value || '');
    const labeled = text.match(/\b(?:read|reading|continue(?:d)?|progress|last\s+read)\b[\s\S]{0,32}?(?:up\s+)?(?:to\s+)?(?:chapter|ch\.?)?\s*#?\s*([\d,]+)/i);
    if (labeled) return numberFrom(labeled[1]);
    const chapterOfTotal = text.match(/\bchapter\s*#?\s*([\d,]+)\s*(?:\/|of)\s*[\d,]+\b/i);
    return chapterOfTotal ? numberFrom(chapterOfTotal[1]) : null;
  }

  function progressFromNode(node) {
    if (!node) return null;
    for (const attribute of PROGRESS_ATTRIBUTES) {
      const value = node.getAttribute && node.getAttribute(attribute);
      const chapter = numberFrom(value);
      if (chapter != null) return chapter;
    }
    const textChapter = progressFromText(node.textContent);
    if (textChapter != null) return textChapter;
    const href = node.getAttribute && node.getAttribute('href');
    const hrefChapter = href && href.match(/\/chapter[_-]?(\d+)(?:[/?#]|$)/i);
    return hrefChapter ? Number(hrefChapter[1]) : null;
  }

  function progressFromTree(node) {
    if (!node) return null;
    const own = progressFromNode(node);
    if (own != null) return own;
    if (!node.querySelectorAll) return null;
    for (const child of node.querySelectorAll('*')) {
      const chapter = progressFromNode(child);
      if (chapter != null) return chapter;
    }
    return null;
  }

  function bookIdFromHref(href) {
    const match = String(href || '').match(/\/book\/([^/?#]+)/i);
    return match ? state.canonicalBookId(match[1]) : null;
  }

  function parseLibraryProgress(root = document) {
    const result = {};
    if (!root || typeof root.querySelectorAll !== 'function') return result;
    root.querySelectorAll('a[href*="/book/"]').forEach((link) => {
      const id = bookIdFromHref(link.getAttribute('href'));
      if (!id) return;
      const shell = link.closest && link.closest('li,article,[class*="book-item"],[class*="story-item"],[class*="library-item"]');
      const chapter = progressFromTree(shell) ?? progressFromTree(link);
      if (chapter == null) return;
      result[id] = Math.max(result[id] || 0, chapter);
    });
    return result;
  }

  async function fetchLibraryProgress() {
    if (typeof fetch !== 'function' || typeof DOMParser !== 'function') return {};
    try {
      const response = await fetch('https://www.webnovel.com/library', {
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'text/html', 'Cache-Control': 'no-cache' },
      });
      if (!response.ok) return {};
      const html = await response.text();
      if (/passport\.webnovel\.com|\/login(?:[./?#]|$)/i.test(response.url || '') ||
        /<title[^>]*>\s*(?:sign\s*in|log\s*in)/i.test(html.slice(0, 4000))) return {};
      const document = new DOMParser().parseFromString(html, 'text/html');
      return parseLibraryProgress(document);
    } catch {
      return {};
    }
  }
  async function sync() {
    if (!storage || typeof storage.getBooks !== 'function') return 0;
    const progress = await fetchLibraryProgress();
    const ids = Object.keys(progress);
    if (!ids.length) return 0;
    const books = await storage.getBooks();
    const now = Date.now();
    const changedIds = [];
    for (const id of ids) {
      const chapter = progress[id];
      if (!books[id] || books[id].chapter === chapter) continue;
      books[id] = { ...books[id], chapter, lastReadAt: now };
      changedIds.push(id);
    }
    const changed = changedIds.length;
    if (!changed) return 0;
    if (typeof storage.setBooks === 'function') {
      await storage.setBooks(books);
    } else if (typeof storage.updateBook === 'function') {
      for (const id of changedIds) {
        const chapter = progress[id];
        await storage.updateBook(id, (book) => ({ ...book, chapter, lastReadAt: now }));
      }
    }
    return changed;
  }

  globalThis.WebnovelExtensionLibrarySync = Object.freeze({
    parseLibraryProgress,
    fetchLibraryProgress,
    sync,
  });
})();
