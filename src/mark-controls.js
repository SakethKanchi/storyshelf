(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const { TITLE_LINK, linkId, watchCards, detailHeading, detailRow, authorLink, coverLink } = globalThis.WebnovelExtensionPageLayouts;
  const { button: kitButton, icon, paintRibbon: fillRibbon } = globalThis.StoryShelfUI;
  const STYLE_ID = 'storyshelf-mark-controls';
  const ADD = 'a.g_bt_add_lib, .j_add_to_library';
  const ACTIONS = [['like', 'Like'], ['dislike', 'Not for me'], ['block', 'Block'], ['readLater', 'Read later']];
  const buttons = new WeakMap();
  const bars = new Map();
  let books = {};
  let page, unwatch, detail, stopWatchingAdd, blockedAuthors;
  let authorWrite = Promise.resolve();
  let bookRequest = 0;

  function addStyle() {
    globalThis.WebnovelExtensionAddStyle(STYLE_ID, `
      :where([data-ss-mark-host]:not(.pr)) { position:relative; }
      .ss-book-actions,.ss-book-byline,.ss-card-marks { display:flex; flex-wrap:wrap; align-items:center; gap:4px; }
      .ss-book-actions { margin:4px 0 12px; gap:8px; }
      :is(.ss-book-actions,.ss-book-byline) .ss-btn { border-color:transparent; background:var(--ss-surface-2); }
      :is(.ss-book-actions,.ss-book-byline) .ss-btn[aria-pressed="true"] { background:var(--ss-accent); color:var(--ss-accent-ink); }
      :is(.ss-book-actions,.ss-book-byline) .ss-btn--danger[aria-pressed="true"] { background:var(--ss-danger); color:var(--ss-danger-ink); }
      .ss-book-byline { gap:8px; }
      .ss-book-byline address { margin:0; }
      .ss-book-byline address > div { font:500 13px/1.4 var(--ss-font); }
      .ss-card-marks { position:absolute; z-index:3; inset-block-start:16px; inset-inline-start:16px; gap:2px; padding:2px;
        border:0; border-radius:999px; opacity:0; pointer-events:none; transition:opacity .15s var(--ss-ease); }
      .ss-card-marks > .ss-btn[aria-pressed="true"] { background:var(--ss-accent); color:var(--ss-accent-ink); }
      .ss-card-marks > .ss-btn--danger[aria-pressed="true"] { background:var(--ss-danger); color:var(--ss-danger-ink); }
      [data-ss-mark-host]:is(:hover,:focus-within) > .ss-card-marks { opacity:1; pointer-events:auto; }
      :where(a,.g_thumb):has(> .ss-ribbon):not(.pa) { position:relative; }
      .j_rank_wrapper .ss-ribbon { inset-inline-end:3px; width:14px; height:17px; padding-block-start:4px; }
      .j_rank_wrapper .ss-ribbon::after { border-inline-width:7px; border-block-end-width:5px; }
      .j_rank_wrapper .ss-ribbon .ss-icon { width:9px; height:9px; stroke-width:3; }
      .j_rank_wrapper > [data-ss-mark-host] > :is(.ml8,.f1) { min-width:0; }
      .j_rank_wrapper > [data-ss-mark-host] { position:relative; }
      /* Ranking rows have room on the inline end, so the hover pill sits there instead of reserving a column. */
      .j_rank_wrapper > [data-ss-mark-host] > .ss-card-marks { inset:auto 12px 12px auto; }
      :is(${ADD}):has(+ .ss-add-options), .ss-add-options .ss-add-trigger {
        box-sizing:border-box; height:48px; vertical-align:middle;
        background:var(--ss-accent-soft); color:var(--ss-accent-text); }
      .cha-header :is(:is(${ADD}):has(+ .ss-add-options), .ss-add-options .ss-add-trigger) { height:36px; line-height:34px; padding-block:0; }
      :is(${ADD}):has(+ .ss-add-options) { margin-inline-end:0; border-start-end-radius:0; border-end-end-radius:0; }
      :is(${ADD}).fl + .ss-add-options { float:left; }
      .ss-add-options { position:relative; display:inline-flex; vertical-align:middle; }
      .ss-add-options .ss-add-trigger { width:36px; border-inline-start-color:currentColor;
        border-start-start-radius:0; border-end-start-radius:0; anchor-name:--ss-add-trigger; }
      .ss-add-options .ss-add-trigger[aria-expanded="true"] .ss-icon { transform:rotate(180deg); }
      .ss-add-menu[hidden], .ss-add-menu .ss-read-later-check[hidden] { display:none !important; }
      .ss-add-menu { box-sizing:border-box; position:absolute; inset-block-start:calc(100% + 4px); inset-inline-end:0; z-index:10;
        width:max-content; max-width:calc(100vw - 16px); margin:0; padding:4px; }
      .ss-add-menu[popover] { position:fixed; inset:auto; position-anchor:--ss-add-trigger;
        position-area:block-end span-inline-start; position-try-fallbacks:flip-block,flip-inline;
        margin-block-start:4px; }
      .ss-add-menu > .ss-btn { display:flex; justify-content:flex-start; width:100%; }
      .ss-read-later-check { display:inline-flex; margin-inline-start:auto; }
      @media (pointer:coarse) { .ss-card-marks { opacity:1; pointer-events:auto; } }
      @media (prefers-reduced-motion:reduce) { .ss-card-marks { transition:none; } }
    `);
  }

  function titleFor(card, id) {
    for (const node of card.querySelectorAll(`${TITLE_LINK},h1,h2,h3,[class*="title"]`)) {
      if (node.querySelector('img')) continue;
      const title = state.cleanBookTitle(node.textContent);
      if (title.length > 1 && title.toLowerCase() !== id.toLowerCase() && !/^[\W_\d]+$/.test(title)
        && !/(?:Ã.|Â.|â.|ð.){2,}/u.test(title) && !/^[A-Za-z0-9+/_=-]{24,}$/.test(title)) return title;
    }
    return '';
  }

  function coverFor(card) {
    for (const node of card.querySelectorAll('img,[style*="background"],[data-src],[data-original],[data-lazy-src]')) {
      const url = node.currentSrc || node.getAttribute('src') || node.getAttribute('data-src')
        || node.getAttribute('data-original') || node.getAttribute('data-lazy-src') || node.getAttribute('srcset')
        || node.getAttribute('style')?.match(/url\(["']?([^)"']+)/i)?.[1];
      if (url) return url.startsWith('//') ? `https:${url}` : url;
    }
    return null;
  }

  function paintSplit(entry, readLater) {
    if (!entry.split) return;
    const { item, check } = entry.split;
    const checked = String(readLater);
    if (item.getAttribute('aria-checked') === checked) return;
    item.setAttribute('aria-checked', checked);
    if (readLater) check.removeAttribute('hidden');
    else check.setAttribute('hidden', '');
  }

  function paintRibbon(entry, kind) {
    if (entry.ribbonKind === kind) return;
    const firstPaint = entry.ribbonKind === undefined;
    entry.ribbonKind = kind;
    if (!kind) {
      entry.ribbon?.remove();
      entry.ribbon = null;
      return;
    }
    if (!entry.ribbon) {
      entry.ribbon = document.createElement('span');
      entry.ribbon.className = 'ss-ribbon';
      // Drop in only when the reader marks a book, never for every card on page load.
      if (!firstPaint) entry.ribbon.dataset.drop = '';
      const link = coverLink(entry.card);
      (link?.querySelector('.g_thumb') || link || entry.card).appendChild(entry.ribbon);
    }
    fillRibbon(entry.ribbon, kind);
  }

  function paint(entry) {
    const book = books[entry.id];
    if (entry.card) paintRibbon(entry, state.ribbonKind(book));
    const mark = book?.mark || null;
    const followed = !!book?.followed;
    const readLater = !!book?.readLater;
    const authorBlocked = !!entry.author && blockedAuthors.some((author) => author.id === entry.author.id);
    if (entry.mark === mark && entry.followed === followed && entry.readLater === readLater && entry.authorBlocked === authorBlocked) return;
    entry.mark = mark;
    entry.followed = followed;
    entry.readLater = readLater;
    entry.authorBlocked = authorBlocked;
    for (const button of entry.buttons) {
      const { action, mark: buttonMark } = button.dataset;
      const press = String(action === 'readLater' ? readLater : action === 'follow' ? followed : action === 'blockAuthor' ? authorBlocked : buttonMark === mark);
      if (button.getAttribute('aria-pressed') !== press) button.setAttribute('aria-pressed', press);
    }
    paintSplit(entry, readLater);
  }

  function mountSplit() {
    const entry = detail;
    const native = entry.bookPage
      ? document.querySelector('.det-info')?.querySelector(ADD) || document.querySelector('a.g_bt_add_lib')
      : document.querySelector('.cha-header')?.querySelector(ADD);
    if (entry.split) {
      if (entry.split.native === native && native.nextElementSibling === entry.split.root) return;
      entry.split.remove();
      entry.split = null;
    }
    if (!native) return;

    const root = document.createElement('span');
    root.className = 'ss-add-options';
    const trigger = kitButton('Library options', { iconName: 'chevron', variant: 'primary', iconOnly: true });
    trigger.classList.add('ss-add-trigger');
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('span');
    menu.id = 'storyshelf-add-menu';
    menu.className = 'ss-add-menu ss-surface';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Library options');
    menu.setAttribute('hidden', '');
    trigger.setAttribute('aria-controls', menu.id);
    // The top layer lets the menu escape the site header's stacking context.
    const topLayer = typeof menu.showPopover === 'function' && globalThis.CSS?.supports('position-area: block-end');
    if (topLayer) menu.setAttribute('popover', 'manual');

    const item = kitButton('Read later', { iconName: 'bookmark', variant: 'ghost' });
    item.setAttribute('role', 'menuitemcheckbox');
    item.dataset.action = 'readLater';
    item.addEventListener('click', () => applyAction(item, entry));
    const check = document.createElement('span');
    check.className = 'ss-read-later-check';
    check.appendChild(icon('check'));
    item.appendChild(check);
    const library = kitButton('Open StoryShelf library', { iconName: 'book', variant: 'ghost' });
    library.setAttribute('role', 'menuitem');
    item.tabIndex = library.tabIndex = -1;
    menu.append(item, library);

    function dismissOutside(event) {
      if (event.target.closest?.('.ss-add-options') !== root) close();
    }

    function dismissOnEscape(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }

    function close(returnFocus = false) {
      if (menu.hasAttribute('hidden')) return;
      document.removeEventListener('click', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape, true);
      if (topLayer) menu.hidePopover();
      menu.setAttribute('hidden', '');
      trigger.setAttribute('aria-expanded', 'false');
      if (returnFocus) trigger.focus();
    }

    function open(focus) {
      if (menu.hasAttribute('hidden')) {
        menu.removeAttribute('hidden');
        if (topLayer) menu.showPopover();
        trigger.setAttribute('aria-expanded', 'true');
        document.addEventListener('click', dismissOutside, true);
        document.addEventListener('focusin', dismissOutside);
        document.addEventListener('keydown', dismissOnEscape, true);
      }
      focus?.focus();
    }

    trigger.addEventListener('click', (event) => {
      if (menu.hasAttribute('hidden')) open(event.detail ? null : item);
      else close(true);
    });
    trigger.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      open(event.key === 'ArrowDown' ? item : library);
    });
    menu.addEventListener('keydown', (event) => {
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? item : event.key === 'End' || event.target.closest('button') === item ? library : item;
      next.focus();
    });
    library.addEventListener('click', () => {
      close(true);
      globalThis.StoryShelfLibrary.open();
    });
    root.append(trigger, menu);
    native.parentElement.insertBefore(root, native.nextSibling || native.nextElementSibling);
    entry.split = { native, root, item, check, remove() { close(); root.remove(); } };
    paintSplit(entry, entry.readLater);
  }

  function mount(bar, { id, card, comic, bookPage }) {
    const entry = { bar, id, card, comic, bookPage, buttons: [] };
    const actions = card ? ACTIONS : [...ACTIONS, ['follow', 'Follow']];
    if (bookPage) {
      const root = document.querySelector('.det-info') || document.body;
      const link = authorLink(root);
      const authorId = /\/profile\/([^/?#]+)/.exec(link?.getAttribute('href'))?.[1];
      if (authorId && link.textContent.trim()) {
        entry.author = { id: authorId, name: link.textContent.trim() };
        entry.byline = link.closest('address');
        actions.push(['blockAuthor', 'Block author']);
      }
    }
    for (const [action, label] of actions) {
      const button = kitButton(label, {
        iconName: action === 'readLater' ? 'bookmark' : action,
        variant: card ? 'ghost' : action === 'block' || action === 'blockAuthor' ? 'danger' : undefined,
        iconOnly: !!card || action === 'readLater',
        pressed: false,
      });
      if (card && action === 'block') button.classList.add('ss-btn--danger');
      if (action === 'follow' || action === 'blockAuthor' || action === 'readLater') button.dataset.action = action;
      else button.dataset.mark = action;
      buttons.set(button, entry);
      entry.buttons.push(button);
      if (action === 'blockAuthor' && entry.byline) {
        const cluster = document.createElement('div');
        cluster.className = 'ss-book-byline';
        entry.bylineHome = entry.byline.parentElement;
        entry.bylineNext = entry.byline.nextElementSibling;
        cluster.append(entry.byline, button);
        bar.appendChild(cluster);
        entry.bylineCluster = cluster;
      } else bar.appendChild(button);
    }
    paint(entry);
    return entry;
  }

  function unmount(entry) {
    if (entry.card) {
      entry.bar.remove();
      entry.ribbon?.remove();
      delete entry.card.dataset.ssMarkHost;
    } else {
      entry.split?.remove();
      if (entry.bylineCluster) {
        entry.bylineHome.insertBefore(entry.byline, entry.bylineNext?.parentElement === entry.bylineHome ? entry.bylineNext : null);
        entry.bylineCluster.remove();
      }
      entry.buttons.forEach((button) => button.remove());
      if (!entry.bar.children.length) entry.bar.remove();
    }
  }

  function renderCards(_rows, added, removed) {
    for (const row of removed) {
      unmount(bars.get(row));
      bars.delete(row);
    }
    for (const row of added) {
      const { card } = row;
      const bar = document.createElement('div');
      bar.className = 'ss-card-marks ss-surface';
      card.dataset.ssMarkHost = '';
      card.appendChild(bar);
      bars.set(row, mount(bar, row));
    }
  }

  async function reloadBooks() {
    const token = ++bookRequest;
    const next = await storage.getBooks();
    if (token !== bookRequest) return;
    books = next;
    if (detail) paint(detail);
    for (const entry of bars.values()) paint(entry);
  }

  async function applyAction(button, entry) {
    const { id, card } = entry;
    if (button.dataset.action === 'blockAuthor') {
      authorWrite = authorWrite.then(async () => {
        const current = (await storage.getSettings()).blockedAuthors;
        const next = current.filter((author) => author.id !== entry.author.id);
        if (next.length === current.length) next.push(entry.author);
        await storage.updateSettings({ blockedAuthors: next });
      });
      return;
    }
    const { action } = button.dataset;
    const coverRoot = card || (entry.bookPage ? document.querySelector('.det-info') || document.body : null);
    await storage.updateBook(id, (book) => {
      let next;
      if (action === 'readLater') next = { ...book, readLater: !book.readLater, updatedAt: Date.now() };
      else if (action === 'follow') next = { ...book, followed: !book.followed, freshChapters: book.followed ? 0 : book.freshChapters, updatedAt: Date.now() };
      else next = state.applyMark(book, button.dataset.mark);
      if (!state.isWanted(next)) return null;
      if (!next.title) {
        if (card) next.title = titleFor(card, id);
        else if (entry.bookPage) next.title = state.cleanBookTitle(detailHeading()?.textContent);
        else for (const link of document.querySelectorAll(TITLE_LINK)) {
          if (linkId(link) !== id || link.querySelector('img')) continue;
          next.title = state.cleanBookTitle(link.textContent);
          if (next.title) break;
        }
      }
      if (entry.comic && !next.comicPath) {
        const href = card.querySelector('a[href*="/comic/"]')?.getAttribute('href');
        const url = href && URL.canParse(href, location.href) && new URL(href, location.href);
        if (url?.origin === location.origin && url.pathname.startsWith('/comic/')) next.comicPath = url.pathname;
      }
      if (coverRoot) next.cover ||= coverFor(coverRoot);
      const author = entry.author?.name || (coverRoot && authorLink(coverRoot)?.textContent.trim());
      if (author && !next.author) next.author = author;
      return next;
    });
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('button');
    const entry = button && buttons.get(button);
    if (!entry) return;
    event.preventDefault();
    event.stopPropagation();
    applyAction(button, entry);
  }, true);

  document.addEventListener('webnovel-extension-books-changed', () => {
    if (unwatch || detail) reloadBooks();
  });

  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    const route = runtime?.route;
    const nextPage = route?.kind === 'list' ? route.page : null;
    const id = ['book', 'chapter'].includes(route?.kind) ? state.canonicalBookId(route.rawBookId) : null;
    blockedAuthors = runtime?.settings.blockedAuthors || [];
    const bookPage = route?.kind === 'book';
    if (nextPage === page && (detail?.id || null) === id && (!detail || (detail.bar.isConnected && detail.bookPage === bookPage))) {
      if (detail) paint(detail);
      return;
    }
    page = nextPage;
    unwatch?.();
    stopWatchingAdd?.();
    unwatch = stopWatchingAdd = null;
    for (const entry of bars.values()) unmount(entry);
    bars.clear();
    if (detail) unmount(detail);
    detail = null;
    if (!page && !id) {
      bookRequest++;
      books = {};
      document.getElementById(STYLE_ID)?.remove();
      return;
    }
    addStyle();
    if (page) unwatch = watchCards(page, renderCards);
    else {
      detail = mount(detailRow(), { id, bookPage });
      mountSplit();
      stopWatchingAdd = globalThis.WebnovelExtensionOnDomChange(mountSplit);
    }
    reloadBooks();
  });
})();
