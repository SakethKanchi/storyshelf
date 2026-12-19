(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const refresh = globalThis.WebnovelExtensionFollowRefresh;
  const { sync } = globalThis.WebnovelExtensionLibrarySync;
  const { button, icon, paintRibbon, columnsPicker } = globalThis.StoryShelfUI;
  const P = 'ss-library-';
  const TABS = [
    ['all', 'All', () => true],
    ['reading', 'Reading', (book) => book.mark !== 'block' && book.chapter > 0 && (!(book.totalChapters > 0) || book.chapter < book.totalChapters)],
    ['read-later', 'Read later', (book) => book.readLater],
    ['liked', 'Liked', (book) => book.mark === 'like'],
    ['follow', 'Following', (book) => book.followed && book.mark !== 'block'],
    ['disliked', 'Not for me', (book) => book.mark === 'dislike'],
    ['blocked', 'Blocked', (book) => book.mark === 'block'],
    ['webnovel', 'WebNovel', (book) => book.inLibrary],
  ];
  const progress = (book) => book.totalChapters > 0 ? Math.min(1, Math.max(0, book.chapter) / book.totalChapters) : 0;
  const SORTS = [
    ['recent', 'Recently read', (a, b) => (b.lastReadAt || 0) - (a.lastReadAt || 0)
      || (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || b.updatedAt - a.updatedAt],
    ['title', 'Title'],
    ['progress', 'Progress', (a, b) => progress(b) - progress(a)],
    ['new', 'New chapters', (a, b) => b.freshChapters - a.freshChapters],
  ];
  const MARKS = [['like', 'Like'], ['dislike', 'Not for me'], ['block', 'Block']];
  const DISPLAY_FIELDS = ['title', 'cover', 'author', 'comicPath', 'chapter', 'totalChapters', 'mark', 'followed', 'readLater', 'freshChapters'];
  const attempted = new Map();
  const pending = new Set();
  let panel, metadataRun;
  let writes = Promise.resolve();

  function add(parent, tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return parent.appendChild(element);
  }

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function setAttr(element, name, value) {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }

  function coverImage(link, id, cover) {
    const base = `https://book-pic.webnovel.com/bookcover/${encodeURIComponent(id)}`;
    const cdn = id.match(/\d{5,}$/)?.[0];
    const sources = new Set();
    if (/^(?:https:)?\/\//i.test(cover)) sources.add(cover.startsWith('//') ? `https:${cover}` : cover);
    if (cdn) {
      const url = `https://book-pic.webnovel.com/bookcover/${cdn}`;
      sources.add(`${url}?imageMogr2/thumbnail/300`);
      sources.add(`${url}?imageMogr2/thumbnail/150`);
      sources.add(url);
    }
    sources.add(base);
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    link.replaceChildren(image);
    const urls = sources.values();
    function next() {
      const { value } = urls.next();
      if (value) image.src = value;
      else if (image.parentElement === link) link.textContent = 'No cover';
    }
    image.onerror = next;
    next();
  }

  function makeCard(id, sequence) {
    const card = document.createElement('article');
    card.className = `${P}card`;
    card.dataset.id = id;
    const link = add(card, 'a', `${P}book`);
    link.target = '_blank';
    link.rel = 'noopener';
    const picture = add(link, 'div', `${P}picture`);
    const cover = add(picture, 'div', `${P}cover`);
    const badge = add(picture, 'span', 'ss-badge ss-badge--accent');
    badge.hidden = true;
    const title = add(link, 'h2', `${P}title`);
    const author = add(card, 'p', `${P}author ss-muted`);
    const meter = add(card, 'div', 'ss-meter');
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-label', 'Reading progress');
    const fill = add(meter, 'span');
    const caption = add(card, 'p', `${P}progress ss-muted ss-num`);
    const retry = card.appendChild(button('Retry book details', { iconName: 'refresh', size: 'sm', variant: 'ghost' }));
    retry.dataset.action = 'retry';
    retry.hidden = true;

    // Shown over the cover on hover or focus, like the browse cards; the ribbon carries the state at rest.
    const actions = add(card, 'div', `${P}actions ss-surface`);
    actions.setAttribute('role', 'toolbar');
    actions.setAttribute('aria-label', 'Book actions');
    const marks = MARKS.map(([mark, label]) => {
      const control = actions.appendChild(button(label, { iconName: mark, iconOnly: true, size: 'sm', pressed: false,
        variant: mark === 'like' ? undefined : 'danger' }));
      control.dataset.action = 'mark';
      control.dataset.mark = mark;
      return control;
    });
    const follow = actions.appendChild(button('Follow', { iconName: 'follow', iconOnly: true, size: 'sm', pressed: false }));
    follow.dataset.action = 'follow';
    const readLater = actions.appendChild(button('Read later', { iconName: 'bookmark', iconOnly: true, size: 'sm', pressed: false }));
    readLater.dataset.action = 'read-later';
    const more = actions.appendChild(button('More actions', { iconName: 'more', iconOnly: true, size: 'sm', variant: 'ghost' }));
    more.dataset.action = 'more';
    const menu = add(actions, 'div', `${P}menu ss-surface`);
    menu.id = `${P}actions-${sequence}`;
    menu.hidden = true;
    more.setAttribute('aria-controls', menu.id);
    more.setAttribute('aria-expanded', 'false');
    const remove = menu.appendChild(button('Remove', { iconName: 'trash', size: 'sm', variant: 'ghost' }));
    remove.dataset.action = 'remove';
    return { card, link, picture, cover, title, author, meter, fill, caption, badge, retry, marks, follow, readLater, more, menu, remove };
  }

  function paintCard(record, id, book) {
    const previous = record.book;
    record.book = book;
    const missing = !refresh.usableTitle(id, book.title) || !(book.totalChapters > 0);
    const retryHidden = !attempted.has(id) || pending.has(id) || (!missing && attempted.get(id));
    if (record.retry.hidden !== retryHidden) record.retry.hidden = retryHidden;
    if (previous && DISPLAY_FIELDS.every((key) => previous[key] === book[key])) return;

    const path = book.comicPath || `/book/${encodeURIComponent(id)}`;
    setAttr(record.link, 'href', `https://www.webnovel.com${path}`);
    const title = refresh.usableTitle(id, book.title) ? book.title : 'Untitled';
    setText(record.title, title);
    setText(record.author, book.author || '');
    if (record.author.hidden === !!book.author) record.author.hidden = !book.author;
    if (!previous || previous.cover !== book.cover) coverImage(record.cover, id, book.cover);
    const chapter = Math.max(0, book.chapter ?? 0);
    const total = book.totalChapters > 0 ? book.totalChapters : 0;
    setText(record.caption, `Chapter ${chapter}${total ? ` of ${total}` : ''}`);
    setAttr(record.meter, 'data-done', String(total > 0 && chapter >= total));
    const width = `${progress(book) * 100}%`;
    if (record.fill.style.width !== width) record.fill.style.width = width;
    if (total) {
      if (record.meter.hasAttribute('aria-valuetext')) record.meter.removeAttribute('aria-valuetext');
      setAttr(record.meter, 'aria-valuemax', String(total));
      setAttr(record.meter, 'aria-valuenow', String(Math.min(chapter, total)));
    } else {
      for (const attr of ['aria-valuemax', 'aria-valuenow']) if (record.meter.hasAttribute(attr)) record.meter.removeAttribute(attr);
      setAttr(record.meter, 'aria-valuetext', `Chapter ${chapter}; total chapters unknown`);
    }
    const fresh = book.freshChapters;
    if (record.badge.hidden === !!fresh) record.badge.hidden = !fresh;
    if (fresh) setText(record.badge, `${fresh} new chapter${fresh === 1 ? '' : 's'}`);
    for (const control of record.marks) setAttr(control, 'aria-pressed', String(control.dataset.mark === book.mark));
    setAttr(record.follow, 'aria-pressed', String(book.followed));
    setAttr(record.readLater, 'aria-pressed', String(book.readLater));
    const kind = state.ribbonKind(book);
    if (kind !== (record.ribbon?.dataset.kind ?? null)) {
      if (!kind) {
        record.ribbon.remove();
        record.ribbon = null;
      } else {
        if (!record.ribbon) {
          record.ribbon = add(record.picture, 'span', 'ss-ribbon');
          // Drop in only when the reader changes a book, not when the dialog first paints.
          if (previous) record.ribbon.dataset.drop = '';
        }
        paintRibbon(record.ribbon, kind);
      }
    }
  }

  function closeMenu(current, restoreFocus = false) {
    const record = current.menu;
    if (!record) return;
    current.menu = null;
    record.more.setAttribute('aria-expanded', 'false');
    record.menu.hidden = true;
    if (restoreFocus) record.more.focus();
  }

  function render(current) {
    if (!current.books) return;
    const { books, grid, cards, empty, emptyText, importButton, followTools, tabs, view, query, sort, counts } = current;
    const entries = current.entries.filter(([, book]) => TABS[view][2](book) &&
      (!query || book.title.toLocaleLowerCase().includes(query) || book.author?.toLocaleLowerCase().includes(query)));
    const compare = SORTS[sort][2];
    entries.sort(([, a], [, b]) => compare?.(a, b) || a.title.localeCompare(b.title));
    const active = document.activeElement;
    const activeCard = active?.closest(`.${P}card`);
    if (grid.hasAttribute('aria-hidden')) {
      grid.replaceChildren();
      grid.removeAttribute('aria-hidden');
    }
    const visible = new Set();
    let next = null;
    for (let index = entries.length - 1; index >= 0; index--) {
      const [id, book] = entries[index];
      let record = cards.get(id);
      if (!record) cards.set(id, record = makeCard(id, current.nextCard++));
      paintCard(record, id, book);
      visible.add(id);
      const { card } = record;
      if (card.parentElement !== grid || card.nextElementSibling !== next) {
        if (card.parentElement === grid && grid.moveBefore) grid.moveBefore(card, next);
        else grid.insertBefore(card, next);
      }
      next = card;
    }
    for (const [id, record] of cards) {
      if (!visible.has(id)) {
        if (current.menu === record) closeMenu(current);
        record.card.remove();
        if (!Object.hasOwn(books, id)) cards.delete(id);
      }
    }
    if (activeCard) {
      if (!activeCard.isConnected || active.hidden) tabs[view].tab.focus();
      else if (active !== document.activeElement) active.focus();
    }
    for (const [index, { tab, count }] of tabs.entries()) {
      setText(count, String(counts[index]));
      setAttr(tab, 'aria-pressed', String(index === view));
    }
    const viewId = TABS[view][0];
    const canImport = !counts[0] || viewId === 'webnovel' && !counts[view];
    setText(emptyText, !counts[0] ? 'Your library is empty.'
      : canImport ? 'No books imported from WebNovel.' : query ? 'No books match. Clear the search or try another tab.'
      : 'No books in this view. Try another tab.');
    if (empty.hidden !== !!entries.length) empty.hidden = !!entries.length;
    if (importButton.hidden === canImport) importButton.hidden = !canImport;
    if (active === importButton && (empty.hidden || importButton.hidden)) tabs[view].tab.focus();
    const followHidden = viewId !== 'follow';
    if (followTools.hidden !== followHidden) followTools.hidden = followHidden;
  }

  async function load(current) {
    const latest = await storage.getBooks();
    if (panel !== current) return;
    current.books = latest;
    current.entries = Object.entries(latest);
    current.counts = TABS.map(() => 0);
    const ids = [];
    for (const [id, book] of current.entries) {
      for (let i = 0; i < TABS.length; i++) if (TABS[i][2](book)) current.counts[i]++;
      if (!attempted.has(id) && (!refresh.usableTitle(id, book.title) || !(book.totalChapters > 0)
        || (!book.inLibrary && !book.author))) ids.push(id);
    }
    queueMetadata(ids);
    render(current);
  }

  async function importLibrary(current) {
    if (current.loading) return;
    const { grid, syncStatus, importButton } = current;
    setText(syncStatus, 'Importing WebNovel library…');
    setAttr(grid, 'aria-busy', 'true');
    importButton.disabled = true;
    const changed = await (current.loading = sync());
    if (panel !== current) return;
    current.loading = null;
    grid.removeAttribute('aria-busy');
    importButton.disabled = false;
    setText(syncStatus, changed == null ? 'Could not import from WebNovel. Sign in to WebNovel and try again.' : '');
    await load(current);
  }

  function queueMetadata(ids) {
    for (const id of ids) pending.add(id);
    if (metadataRun || !pending.size) return;
    metadataRun = (async () => {
      while (pending.size) {
        const batch = [];
        for (const id of pending) {
          attempted.set(id, true);
          batch.push(id);
          if (batch.length === 4) break;
        }
        const metadata = await Promise.all(batch.map((id) => refresh.fetchBookMeta(id, panel?.books[id]?.comicPath)));
        await panel?.loading;
        await (writes = writes.then(async () => {
          const latest = await storage.getBooks();
          let changed = false;
          for (let i = 0; i < batch.length; i++) {
            const id = batch[i];
            pending.delete(id);
            const book = Object.hasOwn(latest, id) && latest[id];
            const meta = metadata[i];
            attempted.set(id, !!meta);
            if (!book || !meta) continue;
            for (const key of ['cover', 'title', 'author', 'totalChapters']) {
              if (meta[key] == null || meta[key] === book[key] || key === 'title' && refresh.usableTitle(id, book.title)
                || key === 'author' && book.author || key === 'totalChapters' && book.followed && book.totalChapters > 0) continue;
              book[key] = meta[key];
              changed = true;
            }
          }
          if (changed && await storage.setBooks(latest)) document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
          else if (panel) render(panel);
        }));
      }
    })().finally(() => { metadataRun = null; });
  }

  function update(id, action, mark) {
    writes = writes.then(async () => {
      await storage.updateBook(id, (book) => {
        if (action === 'mark') return state.applyMark(book, mark);
        if (action === 'follow') return { ...book, followed: !book.followed, freshChapters: book.inLibrary ? book.freshChapters : 0 };
        if (action === 'read-later') return { ...book, readLater: !book.readLater, updatedAt: Date.now() };
        return null;
      });
      document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
    });
  }

  function handleClick(current, { target }) {
    const tab = target.closest('[data-view]');
    const action = target.closest('[data-action]');
    const record = action && current.cards.get(action.closest(`.${P}card`)?.dataset.id);
    const sameMenu = record && record === current.menu;
    if (current.menu && (!sameMenu || action?.dataset.action !== 'more')) closeMenu(current, sameMenu);
    if (tab) {
      const view = TABS.findIndex(([id]) => id === tab.dataset.view);
      if (view !== current.view) { current.view = view; render(current); }
    } else if (action) {
      const { action: name, mark } = action.dataset;
      if (name === 'close-library') current.dialog.close();
      else if (name === 'settings') {
        current.dialog.close();
        globalThis.StoryShelfSettings.open();
      } else if (name === 'import') importLibrary(current);
      else if (name === 'check-follow') refresh.check();
      else if (record && name === 'more') {
        if (sameMenu) closeMenu(current, true);
        else {
          current.menu = record;
          record.more.setAttribute('aria-expanded', 'true');
          record.menu.hidden = false;
          record.remove.focus();
        }
      } else if (record && name === 'retry') {
        record.title.parentElement.focus();
        queueMetadata([record.card.dataset.id]);
        paintCard(record, record.card.dataset.id, record.book);
      } else if (record) update(record.card.dataset.id, name, mark);
    }
  }

  const css = `
    .${P}dialog{box-sizing:border-box;width:min(1200px,calc(100% - 32px));max-width:none;height:calc(100dvh - 48px);max-height:none;margin:auto;padding:0;overflow:auto;overscroll-behavior:contain;font:14px/1.4 var(--ss-font)}
    .${P}dialog::backdrop{background:color-mix(in srgb,var(--ss-bg) 65%,transparent);overflow:hidden;overscroll-behavior:contain}
    .${P}dialog [hidden]{display:none!important}
    .${P}dialog :is(h1,h2,p){margin:0}
    .${P}header{position:sticky;top:0;z-index:4;display:flex;align-items:center;gap:8px;padding:12px 92px 12px 16px;background:var(--ss-surface)}
    .${P}header h1{font-size:20px;font-weight:700;margin-inline-end:4px}
    .${P}header-actions{position:absolute;inset-block-start:14px;inset-inline-end:16px}
    .${P}tabs,.${P}follow-tools,.${P}actions,.${P}header-actions{display:flex;align-items:center;gap:4px}
    .${P}tabs{box-sizing:border-box;min-width:0;overflow-x:auto;scrollbar-width:thin;padding:4px;border:0;border-radius:999px;background:var(--ss-surface-2)}
    .${P}tabs .ss-btn{gap:4px;padding-inline:8px}
    .${P}tabs .ss-num{font-weight:400;color:var(--ss-text-2)}
    .${P}search{position:relative;flex:1 0 108px}
    .${P}search .ss-icon{position:absolute;inset:8px auto auto 12px;color:var(--ss-text-2);pointer-events:none}
    .${P}search > input{width:100%;padding-inline-start:36px;border-radius:999px}
    .${P}header > select{border-radius:999px}
    .${P}follow-tools{gap:8px;flex-wrap:wrap;padding:12px 16px 0}
    .${P}grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(206px,100%),1fr));gap:16px;padding:16px}
    @media (min-width:641px){html[data-ss-lib-cols] .${P}grid{grid-template-columns:repeat(var(--ss-lib-cols),minmax(0,1fr))}}
    .${P}card{position:relative;min-width:0;display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:8px;border:0;border-radius:var(--ss-r-lg);background:var(--ss-surface-2);color:var(--ss-text)}
    .${P}book{display:block;color:inherit;text-decoration:none;min-width:0}
    .${P}book:hover .${P}title{text-decoration:underline}
    .${P}book:focus-visible{outline:2px solid var(--ss-accent);outline-offset:2px}
    .${P}picture{position:relative}
    .${P}picture .ss-badge{position:absolute;bottom:8px;left:8px}
    .${P}cover{display:grid;place-items:center;width:100%;aspect-ratio:3/4;overflow:hidden;border-radius:var(--ss-r-md);background:var(--ss-surface);color:var(--ss-text-2);font-size:12px}
    .${P}cover img{display:block;width:100%;height:100%;object-fit:cover}
    .${P}dialog .${P}title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;margin-top:8px;font:600 14px/1.35 var(--ss-font)}
    .${P}author,.${P}progress,.${P}follow-status{font-size:12px}
    .${P}author{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .${P}card .ss-meter{margin-top:auto}
    .${P}card > .ss-btn{align-self:start}
    .${P}actions{position:absolute;z-index:3;inset:16px auto auto 16px;gap:2px;padding:2px;border:0;border-radius:999px;opacity:0;pointer-events:none;transition:opacity .15s var(--ss-ease)}
    .${P}card:is(:hover,:focus-within) > .${P}actions{opacity:1;pointer-events:auto}
    .${P}actions > .ss-btn{border-color:transparent}
    .${P}actions > .ss-btn[aria-pressed="true"]{background:var(--ss-accent);color:var(--ss-accent-ink)}
    .${P}actions > .ss-btn--danger[aria-pressed="true"]{background:var(--ss-danger);color:var(--ss-danger-ink)}
    .${P}menu{position:absolute;z-index:1;inset:calc(100% + 4px) 0 auto auto;padding:4px}
    .${P}menu button{color:var(--ss-danger-text)}
    .${P}grid:empty{display:none}
    @media (pointer:coarse){.${P}actions{opacity:1;pointer-events:auto}}
    @media (prefers-reduced-motion:reduce){.${P}actions{transition:none}}
    .${P}empty{display:grid;justify-items:start;gap:8px;padding:24px 16px}
    .${P}dialog .${P}sync-status:not(:empty){padding:12px 16px 0}
    .${P}skeleton :is(.${P}title,.${P}progress){height:16px;border-radius:var(--ss-r-sm);background:var(--ss-surface-2)}
    .${P}skeleton .${P}title{width:85%}
    .${P}skeleton .${P}progress{width:60%}
    @media (960px < width <= 1150px){
      .${P}tabs{gap:2px}
      .${P}tabs .ss-btn{gap:3px;padding-inline:5px;font-size:11px}
    }
    @media (max-width:960px){
      .${P}header{flex-wrap:wrap;padding-inline-end:16px}
      .${P}header h1{box-sizing:border-box;flex:1 0 100%;min-height:32px;margin-inline-end:0;padding-inline-end:72px}
      .${P}header-actions{inset-block-start:12px}
      .${P}tabs{flex-wrap:wrap;overflow:visible;border-radius:var(--ss-r-md)}
    }
    @media (max-width:500px){
      .${P}card{--ss-library-thumb:clamp(64px,20vw,88px);position:relative;min-height:calc(var(--ss-library-thumb) * 4 / 3 + 16px);padding-inline-start:calc(var(--ss-library-thumb) + 16px)}
      .${P}picture,.${P}skeleton > .${P}cover{position:absolute;inset:8px auto auto 8px;width:var(--ss-library-thumb)}
      .${P}picture .ss-badge{inset:auto auto 4px 4px;max-width:calc(100% - 8px);height:auto;min-height:20px;padding:4px;text-align:center;line-height:1.15}
      .${P}picture .ss-ribbon{inset-inline-end:4px;width:14px;height:17px;padding-block-start:4px}
      .${P}picture .ss-ribbon::after{border-inline-width:7px;border-block-end-width:5px}
      .${P}picture .ss-ribbon .ss-icon{width:9px;height:9px}
      .${P}dialog .${P}title{margin-top:0}
      .${P}actions{position:static;opacity:1;pointer-events:auto;align-self:start;margin-top:4px;background:none}
    }
  `;

  async function open() {
    if (panel) return;
    globalThis.WebnovelExtensionAddStyle('storyshelf-library', css);
    const dialog = add(document.body, 'dialog', `${P}dialog ss-surface`);
    const current = panel = { dialog, view: 0, query: '', sort: 0, nextCard: 0, cards: new Map() };
    dialog.addEventListener('close', () => {
      dialog.remove();
      panel = null;
      pending.clear();
    });
    dialog.addEventListener('click', (event) => {
      // A click on the backdrop targets the dialog itself, outside its box.
      if (event.target === dialog) {
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
          dialog.close();
          return;
        }
      }
      handleClick(current, event);
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && current.menu) {
        event.preventDefault();
        closeMenu(current, true);
      }
    });
    dialog.addEventListener('focusin', ({ target }) => {
      if (current.menu && target !== current.menu.more && target !== current.menu.remove) closeMenu(current);
    });
    const header = add(dialog, 'header', `${P}header`);
    add(header, 'h1', '', 'Library').id = `${P}heading`;
    dialog.setAttribute('aria-labelledby', `${P}heading`);
    const group = add(header, 'div', `${P}tabs`);
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Library views');
    current.tabs = TABS.map(([id, label], index) => {
      const tab = group.appendChild(button(`${label} `, { size: 'sm', variant: 'ghost', pressed: index === 0 }));
      tab.dataset.view = id;
      if (id === 'webnovel') tab.title = 'In WebNovel library';
      const count = add(tab, 'span', 'ss-num');
      return { tab, count };
    });
    const searchBox = add(header, 'div', `${P}search`);
    searchBox.appendChild(icon('search'));
    const search = add(searchBox, 'input', 'ss-input');
    search.type = 'search';
    search.placeholder = 'Search';
    search.dataset.libraryField = 'query';
    search.setAttribute('aria-label', 'Search books');
    search.addEventListener('input', () => {
      current.query = search.value.trim().toLocaleLowerCase();
      render(current);
    });
    const sort = add(header, 'select', 'ss-input');
    sort.dataset.libraryField = 'sort';
    sort.setAttribute('aria-label', 'Sort library');
    for (const [value, label] of SORTS) add(sort, 'option', '', label).value = value;
    sort.addEventListener('change', () => {
      current.sort = Math.max(0, SORTS.findIndex(([value]) => value === sort.value));
      render(current);
    });
    const columns = header.appendChild(columnsPicker('Cards per row'));
    columns.dataset.libraryField = 'columns';
    columns.value = String(storage.getSettingsSync().libraryColumns || 0);
    columns.addEventListener('change', () => storage.updateSettings({ libraryColumns: Number(columns.value) }));
    const headerActions = add(header, 'div', `${P}header-actions`);
    const settings = headerActions.appendChild(button('Open settings', { iconName: 'settings', iconOnly: true, variant: 'ghost' }));
    settings.dataset.action = 'settings';
    const close = headerActions.appendChild(button('Close library', { iconName: 'close', iconOnly: true, variant: 'ghost' }));
    close.dataset.action = 'close-library';
    close.setAttribute('autofocus', '');

    current.followTools = add(dialog, 'div', `${P}follow-tools`);
    current.followTools.hidden = true;
    const check = current.followTools.appendChild(button('Check for new chapters', { iconName: 'refresh', size: 'sm' }));
    check.dataset.action = 'check-follow';
    const status = add(current.followTools, 'span', `${P}follow-status ss-muted ss-num`);
    status.dataset.followStatus = '';
    status.setAttribute('role', 'status');
    current.syncStatus = add(dialog, 'p', `${P}sync-status ss-muted`);
    current.syncStatus.setAttribute('role', 'status');
    current.empty = add(dialog, 'div', `${P}empty`);
    current.empty.hidden = true;
    current.emptyText = add(current.empty, 'p', 'ss-muted');
    current.emptyText.setAttribute('role', 'status');
    current.importButton = current.empty.appendChild(button('Import from WebNovel library', { iconName: 'book', variant: 'primary' }));
    current.importButton.dataset.action = 'import';
    const grid = current.grid = add(dialog, 'div', `${P}grid`);
    grid.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 6; i++) {
      const skeleton = add(grid, 'article', `${P}card ${P}skeleton`);
      add(skeleton, 'div', `${P}cover`);
      add(skeleton, 'div', `${P}title`);
      add(skeleton, 'div', `${P}progress`);
    }
    dialog.showModal();
    await importLibrary(current);
  }

  document.addEventListener('webnovel-extension-books-changed', () => { if (panel && !panel.loading) load(panel); });
  globalThis.StoryShelfLibrary = Object.freeze({ open });
  if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('Open StoryShelf library', open);
})();
