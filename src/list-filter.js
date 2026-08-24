(() => {
  'use strict';

  const rules = globalThis.WebnovelFilterRules;
  const pageLayouts = globalThis.WebnovelExtensionPageLayouts;
  if (!rules || !pageLayouts || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  const scheduleIdle =
    globalThis.requestIdleCallback ||
    ((callback) => globalThis.setTimeout(callback, 0));

  let settings = null;
  let books = {};
  let observer = null;
  let bodyObserver = null;
  let observerRoot = null;
  let scheduled = false;
  let applying = false;
  let active = false;
  let layout = null;
  const hiddenShells = new Set();
  let metadataCache = null;

  const storage = globalThis.WebnovelExtensionStorage;


  function hasSingleBook(element) {
    const ids = new Set();
    element.querySelectorAll('a[href*="/book/"]').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const match = href.match(/\/book\/([^/?#]+)/i);
      if (match) {
        const id = globalThis.WebnovelBookState
          ? globalThis.WebnovelBookState.canonicalBookId(match[1])
          : match[1];
        if (id) ids.add(id);
      }
    });
    return ids.size === 1;
  }

  function singleBookShell(link, hasSingleBookFor = hasSingleBook) {
    const known = link.closest && layout && link.closest(layout.cardSelectors.join(','));
    if (known && hasSingleBookFor(known)) return known;

    let element = link.parentElement;
    let best = null;
    for (let depth = 0; element && element !== document.body && depth < 9; depth += 1) {
      if (hasSingleBookFor(element)) {
        let rect;
        try {
          rect = element.getBoundingClientRect();
        } catch {
          rect = null;
        }
        if (rect && rect.width >= 80 && rect.width <= 960 && rect.height >= 48 && rect.height <= 640) {
          best = element;
        }
      }
      element = element.parentElement;
    }
    return best;
  }

  function getCards() {
    const cards = new Set();
    const cache = new WeakMap();
    const hasSingleBookCached = (element) => {
      if (cache.has(element)) return cache.get(element);
      const result = hasSingleBook(element);
      cache.set(element, result);
      return result;
    };
    document.querySelectorAll('a[href*="/book/"]').forEach((link) => {
      const card = singleBookShell(link, hasSingleBookCached);
      if (card) cards.add(card);
    });
    return [...cards];
  }


  function parseNumber(pattern, text) {
    const match = String(text || '').match(pattern);
    if (!match) return null;
    const raw = match.slice(1).find((value) => value != null);
    const value = Number(String(raw || '').replace(/,/g, ''));
    return Number.isFinite(value) ? value : null;
  }

  function pageTagFromUrl() {
    const pathname = globalThis.location && globalThis.location.pathname;
    const parts = String(pathname || '').split('/').filter(Boolean);
    const section = (parts[0] || '').toLowerCase();
    if (!['tag', 'tags', 'genre', 'genres', 'category', 'categories'].includes(section)) return '';
    try {
      return decodeURIComponent(parts[1] || '').replace(/[-_]+/g, ' ').trim();
    } catch {
      return parts[1] || '';
    }
  }

  function extractTags(card, text) {
    const tags = [];
    const push = (value) => {
      const tag = String(value || '').replace(/^#\s*/, '').trim();
      if (tag && !tags.includes(tag)) tags.push(tag);
    };
    card.querySelectorAll('a[href*="/tags/"],a[href*="/tag/"]').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const match = href.match(/\/(?:tags?|tag)\/([^/?#]+)/i);
      if (match) {
        try {
          push(decodeURIComponent(match[1]));
        } catch {
          push(match[1]);
        }
      }
      push(link.textContent);
    });
    card
      .querySelectorAll('.g_tags a,[class*="tag"] a,[class*="tag"],a[href*="/stories/"],a[href*="category"],a[href*="genre"]')
      .forEach((element) => {
        const href = element.getAttribute && element.getAttribute('href');
        if (!href || !/\/book\//i.test(href)) push(element.textContent);
      });
    if (tags.length > 0) return tags;
    return [...String(text || '').matchAll(/#\s*([a-z0-9][a-z0-9_./-]*)/gi)].map(
      (match) => match[1]
    );
  }

  function readMeta(card) {
    if (metadataCache && metadataCache.has(card)) return metadataCache.get(card);
    const text = card.textContent.replace(/\s+/g, ' ').trim();
    const link = card.querySelector('a[href*="/book/"]');
    const rawId = link && ((link.getAttribute('href') || '').match(/\/book\/([^/?#]+)/i) || [])[1];
    const bookId = globalThis.WebnovelBookState
      ? globalThis.WebnovelBookState.canonicalBookId(rawId)
      : rawId;
    const savedBook = bookId ? books[bookId] : null;
    const titleNode = card.querySelector('h1,h2,h3,[class*="title"]');
    const title = globalThis.WebnovelBookState
      ? globalThis.WebnovelBookState.cleanBookTitle(titleNode ? titleNode.textContent : '')
      : String(titleNode ? titleNode.textContent : '').trim();
    const meta = {
      id: bookId,
      title,
      text,
      pageTag: pageTagFromUrl(),
      tags: extractTags(card, text),
      rating: parseNumber(/(?:rating|score)\s*[:\-]?\s*([0-5](?:\.\d+)?)/i, text),
      chapters:
        parseNumber(/\b(?:total\s+chapters?|chapter\s+count)\s*[:#]?\s*([\d,]+)/i, text) ??
        parseNumber(/\b([\d,]+)\s+chapters?\b/i, text),
      stones:
        parseNumber(/(?:power\s+stones?|stones?)\s*[:#]?\s*([\d,]+)/i, text) ??
        parseNumber(/\b([\d,]+)\s+(?:power\s+)?stones?\b/i, text),
      blocked: card.dataset.webnovelBlocked === 'true' || (savedBook && savedBook.mark === 'block'),
      inLibrary: card.dataset.webnovelInLibrary === 'true' || !!savedBook,
    };
    if (metadataCache) metadataCache.set(card, meta);
    return meta;
  }

  function shellFor(card) {
    const listItem = card.closest('li');
    if (listItem && hasSingleBook(listItem)) return listItem;
    return card;
  }

  function hideShell(shell) {
    if (!hiddenShells.has(shell)) {
      shell.dataset.webnovelPreviousDisplay = shell.style.display || '';
      hiddenShells.add(shell);
    }
    shell.dataset.webnovelTagfilterHidden = 'true';
    shell.style.display = 'none';
  }

  function showShell(shell) {
    if (!hiddenShells.has(shell)) return;
    shell.style.display = shell.dataset.webnovelPreviousDisplay || '';
    delete shell.dataset.webnovelPreviousDisplay;
    delete shell.dataset.webnovelTagfilterHidden;
    hiddenShells.delete(shell);
  }

  function clearHidden() {
    hiddenShells.forEach(showShell);
  }

  function findObserverRoot(cards) {
    const first = cards[0];
    if (!first) return null;
    let element = first.parentElement;
    for (let depth = 0; element && element !== document.body && depth < 5; depth += 1) {
      const label = `${element.tagName} ${String(element.className || '')}`.toLowerCase();
      if (
        element.tagName === 'UL' ||
        element.tagName === 'OL' ||
        label.includes('infinite') ||
        label.includes('list') ||
        label.includes('grid')
      ) {
        return element;
      }
      element = element.parentElement;
    }
    return first.parentElement;
  }

  function watchRoot(root) {
    if (!root || observerRoot === root || typeof MutationObserver === 'undefined') return;
    if (observer) observer.disconnect();
    observerRoot = root;
    observer = new MutationObserver(() => {
      if (!active) return;
      scheduleApply();
    });
    observer.observe(root, { childList: true, subtree: true });
  }

  function nodeHasBookLink(node) {
    return node?.matches?.('a[href*="/book/"]')
      || node?.querySelector?.('a[href*="/book/"]');
  }

  function watchBodyForRootReplacement() {
    if (
      !active
      || bodyObserver
      || typeof MutationObserver === 'undefined'
      || !document.body
    ) return;
    bodyObserver = new MutationObserver((mutations) => {
      if (!active) return;
      const records = Array.isArray(mutations) ? mutations : [];
      const hasBookContent = records.some((mutation) =>
        nodeHasBookLink(mutation && mutation.target)
        || [
          ...((mutation && mutation.addedNodes) || []),
          ...((mutation && mutation.removedNodes) || []),
        ].some(nodeHasBookLink)
      );
      if (!hasBookContent) return;
      const cards = getCards();
      watchRoot(findObserverRoot(cards) || document.body);
      scheduleApply();
    });
    bodyObserver.observe(document.body, { childList: true, subtree: true });
  }

  function sortCards(cards) {
    const mode = settings && settings.sortMode;
    const numericModes = new Set(['rating', 'chapters', 'chaptersAsc', 'stones']);
    if (!mode || (!numericModes.has(mode) && mode !== 'title')) return;
    const shells = [...new Set(cards.map(shellFor))];
    if (shells.length < 2) return;
    const parent = shells[0].parentElement;
    if (!parent || shells.some((shell) => shell.parentElement !== parent)) return;
    const sorted = shells
      .map((shell, index) => ({ shell, index, meta: readMeta(shell) }))
      .sort((left, right) => {
        if (mode === 'title') {
          return left.meta.title.localeCompare(right.meta.title) || left.index - right.index;
        }
        const key = mode === 'chaptersAsc' ? 'chapters' : mode;
        const a = left.meta[key];
        const b = right.meta[key];
        if (a == null && b == null) return left.index - right.index;
        if (a == null) return 1;
        if (b == null) return -1;
        const direction = mode === 'chaptersAsc' ? 1 : -1;
        return direction * (a - b) || left.index - right.index;
      })
      .map(({ shell }) => shell);
    const currentOrder = [...parent.children].filter((child) => shells.includes(child));
    const changed = sorted.some((shell, index) => currentOrder[index] !== shell);
    if (changed) sorted.forEach((shell) => parent.appendChild(shell));
  }
  function apply() {
    if (!active || applying) return;
    applying = true;
    metadataCache = new WeakMap();
    try {
      const cards = getCards();
      const current = new Set();
      if (settings && settings.filtersEnabled !== false) {
        cards.forEach((card) => {
          const shell = shellFor(card);
          current.add(shell);
          const result = rules.evaluate(readMeta(card), settings);
          if (result.hidden) hideShell(shell);
          else showShell(shell);
        });
      } else {
        clearHidden();
      }
      hiddenShells.forEach((shell) => {
        if (!current.has(shell)) showShell(shell);
      });
      watchRoot(findObserverRoot(cards) || document.body);
      watchBodyForRootReplacement();
      sortCards(cards);
    } finally {
      metadataCache = null;
      applying = false;
    }
  }

  function scheduleApply() {
    if (scheduled || !active) return;
    scheduled = true;
    scheduleIdle(() => {
      scheduled = false;
      apply();
    }, { timeout: 1000 });
  }
  function stop() {
    active = false;
    scheduled = false;
    layout = null;
    books = {};
    if (observer) observer.disconnect();
    if (bodyObserver) bodyObserver.disconnect();
    observer = null;
    bodyObserver = null;
    observerRoot = null;
    clearHidden();
  }

  async function loadBooks() {
    books = storage && typeof storage.getBooks === 'function' ? await storage.getBooks() : {};
    if (active) scheduleApply();
  }

  function handleRuntime(runtime) {
    layout = runtime && runtime.route ? pageLayouts.forRoute(runtime.route) : null;
    if (!runtime || !layout) {
      stop();
      return;
    }
    settings = runtime.settings;
    active = true;
    loadBooks();
    scheduleApply();
  }

  document.addEventListener('webnovel-extension-books-changed', () => {
    if (active) loadBooks();
  });

  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
