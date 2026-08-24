(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const pageLayouts = globalThis.WebnovelExtensionPageLayouts;
  if (!state || !storage || !pageLayouts || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  let runtime = null;
  let active = false;
  let layout = null;
  let books = {};
  let domObserver = null;
  let renderScheduled = false;
  let lastTrackedKey = '';

  function parseChapterNumber(text) {
    const value = String(text || '');
    const match =
      value.match(/chapter\s*[#.]?\s*(\d+)/i) ||
      value.match(/\bch\.?\s*(\d+)\b/i) ||
      value.match(/^\s*(\d+)\s*[-–:.]/);
    return match ? Number(match[1]) : null;
  }

  function bookId() {
    return state.canonicalBookId(runtime && runtime.route.rawBookId);
  }

  function chapterNumber() {
    const heading = document.querySelector('h1, .cha-tit, [class*="chapter-title"], .chapter-title');
    const fromHeading = parseChapterNumber(heading && heading.textContent);
    if (fromHeading != null) return fromHeading;
    const fromSegment = parseChapterNumber(runtime && runtime.route.chapterSegment);
    if (fromSegment != null) return fromSegment;
    const breadcrumb = document.querySelector('[class*="crumb"], .breadcrumb, nav');
    return parseChapterNumber(breadcrumb && breadcrumb.textContent);
  }

  function pageTitle(id) {
    const links = document.querySelectorAll('a[href*="/book/"]');
    for (const link of links) {
      const raw = (link.getAttribute('href') || '').match(/\/book\/([^/?#]+)/i);
      if (!raw || state.canonicalBookId(raw[1]) !== id || link.querySelector('img')) continue;
      const title = state.cleanBookTitle(link.textContent || '');
      if (title && title.length > 1) return title;
    }
    const heading = document.querySelector('[class*="book-name"], [class*="book-title"]');
    const title = state.cleanBookTitle(heading && heading.textContent);
    return title && !parseChapterNumber(title) ? title : '';
  }

  function pageCover() {
    const image = [...document.querySelectorAll('img[src]')].find((element) => /book|cover|novel/i.test(element.src));
    return image ? image.src : null;
  }

  function pageTotalChapters() {
    const text = document.body ? document.body.textContent : '';
    const match =
      text.match(/(?:total\s+chapters?|chapter\s+count)\s*[:#]?\s*([\d,]+)/i) ||
      text.match(/\b([\d,]+)\s+chapters?\b/i);
    return match ? Number(match[1].replace(/,/g, '')) : null;
  }

  function renderProgress(book) {
    if (!runtime || !['book', 'chapter'].includes(runtime.route.kind)) return;
    let element = document.querySelector('.webnovel-extension-progress');
    if (!book) {
      if (element) element.remove();
      return;
    }
    if (!element) {
      element = document.createElement('div');
      element.className = 'webnovel-extension-progress';
      const heading = document.querySelector('h1, h2, [class*="book-name"], [class*="book-title"]');
      (heading && heading.parentElement ? heading.parentElement : document.body).prepend(element);
    }
    const progress = book.chapter == null
      ? 'saved'
      : `chapter ${book.chapter}${book.totalChapters ? ` / ${book.totalChapters}` : ''}`;
    element.textContent = `Reading progress · ${progress}`;
  }

  function cardFor(link) {
    const selector = layout && layout.cardSelectors.join(',');
    const known = selector && link.closest && link.closest(selector);
    if (known && known.querySelectorAll('a[href*="/book/"]').length > 0) return known;
    let element = link.parentElement;
    let best = null;
    for (let depth = 0; element && element !== document.body && depth < 8; depth += 1) {
      const ids = new Set();
      element.querySelectorAll('a[href*="/book/"]').forEach((candidate) => {
        const match = (candidate.getAttribute('href') || '').match(/\/book\/([^/?#]+)/i);
        if (match) ids.add(state.canonicalBookId(match[1]));
      });
      if (ids.size === 1) {
        let rect = null;
        try { rect = element.getBoundingClientRect(); } catch {}
        if (rect && rect.width >= 80 && rect.width <= 960 && rect.height >= 48 && rect.height <= 640) best = element;
      }
      element = element.parentElement;
    }
    return best;
  }

  function renderCardProgress(card, id, book) {
    let element = card.querySelector('.webnovel-extension-card-progress');
    if (!book || book.chapter == null) {
      if (element) element.remove();
      return;
    }
    if (!element) {
      element = document.createElement('div');
      element.className = 'webnovel-extension-card-progress';
      const title = card.querySelector('h1, h2, h3, [class*="title"]');
      if (title && title.parentElement) title.parentElement.appendChild(element);
      else card.appendChild(element);
    }
    element.dataset.id = id;
    const text = `Reading · chapter ${book.chapter}${book.totalChapters ? ` / ${book.totalChapters}` : ''}`;
    if (element.textContent !== text) element.textContent = text;
  }

  function isOwnProgressMutation(mutation) {
    const target = mutation && mutation.target;
    if (target?.closest?.('.webnovel-extension-card-progress')) return true;
    const nodes = [
      ...((mutation && mutation.addedNodes) || []),
      ...((mutation && mutation.removedNodes) || []),
    ].filter((node) => node && node.nodeType === 1);
    return nodes.length > 0 && nodes.every((node) =>
      node.matches?.('.webnovel-extension-card-progress')
      || node.querySelector?.('.webnovel-extension-card-progress')
    );
  }


  function renderListProgress() {
    if (!active || !runtime || runtime.route.kind !== 'list' || !layout) return;
    const seen = new Set();
    document.querySelectorAll('a[href*="/book/"]').forEach((link) => {
      const card = cardFor(link);
      if (!card || seen.has(card)) return;
      seen.add(card);
      const match = (link.getAttribute('href') || '').match(/\/book\/([^/?#]+)/i);
      const id = match && state.canonicalBookId(match[1]);
      if (id) renderCardProgress(card, id, books[id] || null);
    });
  }

  function scheduleRender() {
    if (renderScheduled || !active || runtime.route.kind !== 'list') return;
    renderScheduled = true;
    Promise.resolve().then(() => {
      renderScheduled = false;
      renderListProgress();
    });
  }

  function watchListDom() {
    if (domObserver || !active || runtime.route.kind !== 'list' || typeof MutationObserver !== 'function' || !document.body) return;
    domObserver = new MutationObserver((mutations) => {
      if (mutations.length === 0 || mutations.every(isOwnProgressMutation)) return;
      scheduleRender();
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  function clearListProgress() {
    document.querySelectorAll('.webnovel-extension-card-progress').forEach((element) => element.remove());
  }

  async function track() {
    const id = bookId();
    if (!id || !runtime || runtime.route.kind !== 'chapter') return;
    const key = `${location.pathname}${location.search}`;
    if (key === lastTrackedKey) return;
    lastTrackedKey = key;
    const books = await storage.getBooks();
    if (!books[id]) return;
    const chapter = chapterNumber();
    const title = pageTitle(id);
    const cover = pageCover();
    const totalChapters = pageTotalChapters();
    const updatedBook = await storage.updateBook(id, (book) => {
      const next = { ...book, lastReadAt: Date.now() };
      if (chapter != null && (next.chapter == null || chapter > next.chapter)) next.chapter = chapter;
      if (title && !next.title) next.title = title;
      if (cover && !next.cover) next.cover = cover;
      if (totalChapters != null && (next.totalChapters == null || totalChapters > next.totalChapters)) {
        next.totalChapters = totalChapters;
      }
      return next;
    });
    renderProgress(updatedBook);
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
  }

  async function load() {
    if (!active || !runtime) return;
    books = await storage.getBooks();
    if (runtime.route.kind === 'list') {
      renderListProgress();
      watchListDom();
      return;
    }
    renderProgress(books[bookId()] || null);
    track();
  }

  function handleRuntime(nextRuntime) {
    runtime = nextRuntime;
    layout = nextRuntime && nextRuntime.route ? pageLayouts.forRoute(nextRuntime.route) : null;
    active = !!nextRuntime && ['list', 'book', 'chapter'].includes(nextRuntime.route.kind);
    if (runtime && runtime.route.kind !== 'list' && domObserver) {
      domObserver.disconnect();
      domObserver = null;
    }
    if (!active) {
      clearListProgress();
      document.querySelectorAll('.webnovel-extension-progress').forEach((element) => element.remove());
      return;
    }
    lastTrackedKey = '';
    load();
  }
  if (!document.getElementById('webnovel-extension-progress-style')) {
    const style = document.createElement('style');
    style.id = 'webnovel-extension-progress-style';
    style.textContent = '.webnovel-extension-progress{margin:8px 0;color:#8c8c9a;font-size:12px}.webnovel-extension-card-progress{margin-top:6px;color:#8c8c9a;font-size:12px;line-height:1.3}';
    document.documentElement.appendChild(style);
  }

  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
