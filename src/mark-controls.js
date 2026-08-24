(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const pageLayouts = globalThis.WebnovelExtensionPageLayouts;
  if (!state || !storage || !pageLayouts || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  const MARKS = [
    ['like', '👍', 'Like'],
    ['dislike', '👎', 'Not for me'],
    ['block', '🚫', 'Block'],
  ];
  let runtime = null;
  let active = false;
  let renderToken = 0;
  let domObserver = null;
  let renderScheduled = false;
  let layout = null;

  function isExtensionNode(node) {
    if (!node) return true;
    const id = node.id || '';
    const classes = String(node.className || '');
    return id === 'webnovel-extension-mark-style'
      || classes.includes('webnovel-extension-mark-bar')
      || classes.includes('webnovel-extension-book-actions');
  }

  function isExtensionMutation(mutation) {
    const target = mutation && mutation.target;
    if (target && target.closest && target.closest('.webnovel-extension-mark-bar, .webnovel-extension-book-actions')) return true;
    const nodes = [
      ...((mutation && mutation.addedNodes) || []),
      ...((mutation && mutation.removedNodes) || []),
    ];
    return nodes.length > 0 && nodes.every(isExtensionNode);
  }

  function scheduleRender() {
    if (!active || renderScheduled) return;
    renderScheduled = true;
    Promise.resolve().then(() => {
      renderScheduled = false;
      if (active) renderCards();
    });
  }

  function mutationHasBookContent(mutation) {
    const target = mutation && mutation.target;
    if (target?.closest?.('a[href*="/book/"]') || target?.querySelector?.('a[href*="/book/"]')) return true;
    const nodes = [
      ...((mutation && mutation.addedNodes) || []),
      ...((mutation && mutation.removedNodes) || []),
    ];
    return nodes.some((node) =>
      node?.matches?.('a[href*="/book/"]')
      || node?.querySelector?.('a[href*="/book/"]')
    );
  }

  function watchDom() {
    if (runtime?.route.kind !== 'list') return;
    if (domObserver || typeof MutationObserver !== 'function' || !document.body) return;
    domObserver = new MutationObserver((mutations) => {
      if (!active || mutations.length === 0 || mutations.every(isExtensionMutation)) return;
      if (!mutations.some(mutationHasBookContent)) return;
      scheduleRender();
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  let books = {};

  function injectStyle() {
    if (document.getElementById('webnovel-extension-mark-style')) return;
    const style = document.createElement('style');
    style.id = 'webnovel-extension-mark-style';
    style.textContent = `
      .webnovel-extension-mark-bar { position: absolute; z-index: 20; top: 4px; left: 4px; display: flex; gap: 2px; opacity: 0; transition: opacity .12s; pointer-events: none; }
      .webnovel-extension-mark-host:hover > .webnovel-extension-mark-bar,
      .webnovel-extension-mark-bar.is-marked,
      .webnovel-extension-mark-bar:focus-within { opacity: 1; }
      .webnovel-extension-mark-bar button { width: 24px; height: 24px; padding: 0; border: 0; border-radius: 999px; background: rgba(12, 12, 18, .9); color: #fff; cursor: pointer; pointer-events: auto; }
      .webnovel-extension-mark-bar button.is-active { background: #fff; }
      .webnovel-extension-mark-bar button[data-mark="like"].is-active { color: #2f9e44; }
      .webnovel-extension-mark-bar button[data-mark="dislike"].is-active { color: #e8590c; }
      .webnovel-extension-mark-bar button[data-mark="block"].is-active { color: #e03131; }
      .webnovel-extension-book-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
      .webnovel-extension-book-actions button { border: 1px solid currentColor; border-radius: 999px; padding: 6px 10px; background: transparent; color: inherit; cursor: pointer; }
      .webnovel-extension-book-actions button.is-active { background: currentColor; color: Canvas; }
      .webnovel-extension-book-actions button[data-action="follow"].is-active { border-color: #2f9e44; background: #2f9e44; }
    `;
    document.documentElement.appendChild(style);
  }

  function bookIdFromHref(href) {
    const match = String(href || '').match(/\/book\/([^/?#]+)/i);
    return match ? state.canonicalBookId(match[1]) : null;
  }

  function idsIn(element) {
    const ids = new Set();
    if (!element || !element.querySelectorAll) return ids;
    element.querySelectorAll('a[href*="/book/"]').forEach((link) => {
      const id = bookIdFromHref(link.getAttribute('href'));
      if (id) ids.add(id);
    });
    return ids;
  }

  function cardFor(link) {
    const selector = layout && layout.cardSelectors.join(',');
    const known = selector && link.closest && link.closest(selector);
    if (known && idsIn(known).size === 1) return known;

    let element = link.parentElement;
    let best = null;
    for (let depth = 0; element && element !== document.body && depth < 8; depth += 1) {
      if (idsIn(element).size === 1) {
        let rect = null;
        try { rect = element.getBoundingClientRect(); } catch {}
        if (rect && rect.width >= 80 && rect.width <= 960 && rect.height >= 48 && rect.height <= 640) best = element;
      }
      element = element.parentElement;
    }
    return best;
  }

  function titleFor(card, id) {
    const candidates = card ? card.querySelectorAll('a[href*="/book/"], h1, h2, h3, [class*="title"]') : [];
    for (const element of candidates) {
      if (element.querySelector && element.querySelector('img')) continue;
      const title = state.cleanBookTitle(element.textContent || '');
      if (title && title.length > 1 && title.toLowerCase() !== id.toLowerCase() && !/^[\W_\d]+$/.test(title) && !/(?:Ã.|Â.|â.|ð.){2,}/u.test(title) && !/^[A-Za-z0-9+/_=-]{24,}$/.test(title)) return title;
    }
    return '';
  }

  function coverFor(card) {
    if (!card || !card.querySelectorAll) return '';
    const candidates = card.querySelectorAll('img,[style*="background"],[data-src],[data-original],[data-lazy-src]');
    for (const element of candidates) {
      const value =
        element.currentSrc ||
        element.getAttribute('src') ||
        element.getAttribute('data-src') ||
        element.getAttribute('data-original') ||
        element.getAttribute('data-lazy-src') ||
        element.getAttribute('srcset') ||
        element.getAttribute('style')?.match(/url\(["']?([^)"']+)/i)?.[1] ||
        '';
      if (value) return value.startsWith('//') ? `https:${value}` : value;
    }
    return '';
  }

  function detailMetadata(id) {
    const heading = document.querySelector('h1, h2, [class*="book-name"], [class*="book-title"]');
    const title = titleFor(heading?.parentElement || document.body, id) || state.cleanBookTitle(heading?.textContent || '');
    const cover = coverFor(document.querySelector('.det-info') || document.body);
    return { title, cover };
  }


  function coverHost(card) {
    const links = card ? card.querySelectorAll('a[href*="/book/"]') : [];
    for (const link of links) {
      if (link.querySelector && link.querySelector('img')) return link;
    }
    const image = card && card.querySelector('a[href*="/book/"] img');
    return image ? image.parentElement : card;
  }

  function paintBar(bar, id) {
    const current = books[id] || null;
    const mark = current && current.mark;
    bar.dataset.id = id;
    bar.classList.toggle('is-marked', !!mark);
    bar.querySelectorAll('button[data-mark]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.mark === mark);
      button.setAttribute('aria-pressed', button.dataset.mark === mark ? 'true' : 'false');
    });
  }

  function positionHost(host) {
    if (!host || !host.style || !host.dataset || host.dataset.webnovelMarkPositionSet === 'true') return;
    let position = '';
    if (typeof globalThis.getComputedStyle === 'function') {
      try { position = globalThis.getComputedStyle(host).position || ''; } catch {}
    }
    if (position && position !== 'static') return;
    host.dataset.webnovelMarkPreviousPosition = host.style.position || '';
    host.style.position = 'relative';
    host.dataset.webnovelMarkPositionSet = 'true';
  }

  function ensureBar(card, id) {
    const cover = coverHost(card);
    const host = cover && cover.parentElement && idsIn(cover.parentElement).size === 1
      ? cover.parentElement
      : card;
    if (!host) return;
    positionHost(host);
    host.classList.add('webnovel-extension-mark-host');
    let bar = host.querySelector(':scope > .webnovel-extension-mark-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'webnovel-extension-mark-bar';
      MARKS.forEach(([mark, icon, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.mark = mark;
        button.title = label;
        button.setAttribute('aria-label', label);
        button.textContent = icon;
        bar.appendChild(button);
      });
      host.appendChild(bar);
    }
    paintBar(bar, id);
  }

  function renderCards() {
    if (!active || !runtime || !['list', 'book', 'chapter'].includes(runtime.route.kind)) return;
    if (runtime.route.kind === 'list') {
      const seen = new Set();
      document.querySelectorAll('a[href*="/book/"]').forEach((link) => {
        const card = cardFor(link);
        if (!card || seen.has(card)) return;
        seen.add(card);
        const id = bookIdFromHref(link.getAttribute('href'));
        if (id) ensureBar(card, id);
      });
    }
    renderBookActions();
  }

  function renderBookActions() {
    if (!runtime || !['book', 'chapter'].includes(runtime.route.kind)) return;
    const links = [...document.querySelectorAll('a[href*="/book/"]')];
    const id = state.canonicalBookId(runtime.route.rawBookId)
      || links.map((link) => bookIdFromHref(link.getAttribute('href'))).find(Boolean);
    if (!id) return;
    let actions = document.querySelector('.webnovel-extension-book-actions');
    if (!actions) {
      actions = document.createElement('div');
      actions.className = 'webnovel-extension-book-actions';
      const heading = document.querySelector('h1, h2, [class*="book-name"], [class*="book-title"]');
      (heading && heading.parentElement ? heading.parentElement : document.body).prepend(actions);
    }
    actions.dataset.id = id;
    actions.replaceChildren();
    MARKS.forEach(([mark, icon, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.mark = mark;
      button.textContent = `${icon} ${label}`;
      actions.appendChild(button);
    });
    const follow = document.createElement('button');
    follow.type = 'button';
    follow.className = 'webnovel-extension-book-follow';
    follow.dataset.action = 'follow';
    follow.textContent = books[id]?.followed ? 'Following' : 'Follow';
    follow.classList.toggle('is-active', !!books[id]?.followed);
    follow.setAttribute('aria-pressed', books[id]?.followed ? 'true' : 'false');
    actions.appendChild(follow);

    paintBar(actions, id);
  }

  async function loadBooks() {
    books = await storage.getBooks();
    if (active) renderCards();

  }
  async function toggleMark(id, button) {
    const token = ++renderToken;
    const owner = button.closest('.webnovel-extension-mark-bar, .webnovel-extension-book-actions');
    const selector = layout && layout.cardSelectors.join(',');
    let card = selector && owner && owner.closest(selector);
    if (!card) {
      card = owner && owner.parentElement;
      if (card && card.tagName === 'A') card = cardFor(card) || card;
      for (let depth = 0; card && card !== document.body && depth < 8; depth += 1) {
        if (idsIn(card).size === 1) break;
        card = card.parentElement;
      }
    }
    card = card || document.body;
    const next = await storage.updateBook(id, (book) => {
      const marked = state.applyMark(book, button.dataset.mark);
      if (marked) {
        if (!marked.title) marked.title = titleFor(card, id);
        if (!marked.cover) marked.cover = coverFor(card) || null;
      }
      return marked;
    });
    if (token !== renderToken) return;
    books = await storage.getBooks();
    renderCards();
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
    if (next) button.focus();
  }

  async function toggleFollow(id, button) {
    const token = ++renderToken;
    const metadata = detailMetadata(id);
    const next = await storage.updateBook(id, (book) => {
      const following = !book.followed;
      const updated = {
        ...book,
        followed: following,
        title: book.title || metadata.title,
        cover: book.cover || metadata.cover || null,
        freshChapters: following ? book.freshChapters : 0,
        updatedAt: Date.now(),
      };
      return state.isWanted(updated) ? updated : null;
    });
    if (token !== renderToken) return;
    books = await storage.getBooks();
    renderCards();
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
    if (next) button.focus();
  }


  function onClick(event) {
    const button = event.target.closest && event.target.closest('.webnovel-extension-mark-bar button, .webnovel-extension-book-actions button');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const owner = button.closest('.webnovel-extension-mark-bar, .webnovel-extension-book-actions');
    const id = owner && state.canonicalBookId(owner.dataset.id);
    if (!id) return;
    if (button.dataset.action === 'follow') toggleFollow(id, button);
    else if (button.dataset.mark) toggleMark(id, button);
  }

  function stop() {
    active = false;
    layout = null;
    if (domObserver) domObserver.disconnect();
    domObserver = null;
    renderScheduled = false;
    document.querySelectorAll('.webnovel-extension-mark-bar, .webnovel-extension-book-actions').forEach((element) => element.remove());
    document.querySelectorAll('.webnovel-extension-mark-host').forEach((element) => {
      if (element.dataset.webnovelMarkPositionSet === 'true') {
        element.style.position = element.dataset.webnovelMarkPreviousPosition || '';
        delete element.dataset.webnovelMarkPositionSet;
        delete element.dataset.webnovelMarkPreviousPosition;
      }
      element.classList.remove('webnovel-extension-mark-host');
    });
  }

  function handleRuntime(nextRuntime) {
    const nextLayout = nextRuntime && nextRuntime.route
      ? pageLayouts.forRoute(nextRuntime.route)
      : null;
    const isDetail = nextRuntime && ['book', 'chapter'].includes(nextRuntime.route.kind);
    if (!nextRuntime || (!nextLayout && !isDetail)) {
      stop();
      return;
    }
    runtime = nextRuntime;
    layout = nextLayout;
    active = true;
    injectStyle();
    watchDom();
    loadBooks();
    renderCards();
  }


  document.addEventListener('click', onClick, true);
  document.addEventListener('webnovel-extension-books-changed', () => {
    if (active) loadBooks();
  });
  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
