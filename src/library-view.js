(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  if (!state || !storage || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  const MARKS = [
    ['like', '👍'],
    ['dislike', '👎'],
    ['block', '🚫'],
  ];
  const COLUMNS = [
    ['queue', 'Up next'],
    ['reading', 'Reading'],
    ['hold', 'On hold'],
    ['done', 'Done / drop'],
  ];
  let runtime = null;
  let active = false;
  let root = null;
  let view = 'grid';
  let books = {};
  const metadataAttempts = new Set();

  function columnFor(book) {
    if (state.BOARD_COL_IDS.includes(book.boardCol)) return book.boardCol;
    if (book.mark === 'block') return 'done';
    if (book.mark === 'dislike') return 'hold';
    if (book.chapter != null || book.lastReadAt) return 'reading';
    return 'queue';
  }

  function entries() {
    return Object.entries(books).sort(([, a], [, b]) => {
      const orderA = a.sortOrder == null ? Number.MAX_SAFE_INTEGER : a.sortOrder;
      const orderB = b.sortOrder == null ? Number.MAX_SAFE_INTEGER : b.sortOrder;
      return orderA - orderB || (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  function titleLooksBad(id, value) {
    const title = state.cleanBookTitle(value);
    return !title
      || title.toLowerCase() === String(id).toLowerCase()
      || title.length > 160
      || /[\uFFFD{}[\]]/.test(title)
      || /^(?:undefined|null|nan)$/i.test(title)
      || /(?:Ã.|Â.|â.|ð.){2,}/u.test(title)
      || /^[A-Za-z0-9+/_=-]{24,}$/.test(title)
      || /^[\W_\d]+$/.test(title);
  }

  function displayTitle(id, book) {
    const title = state.cleanBookTitle(book.title);
    if (!titleLooksBad(id, title)) {
      return title.replace(/(?:[_-]|\s)\d{5,}$/, '').trim() || title;
    }
    const fallback = String(id).replace(/[_-]?\d{5,}$/, '').replace(/[_-]+/g, ' ').trim();
    return fallback || String(id);
  }

  function addText(parent, tag, text, className = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    parent.appendChild(element);
    return element;
  }

  function normalizeCoverSource(value) {
    const source = String(value || '').trim();
    return source.startsWith('//') ? `https:${source}` : source;
  }

  function coverCandidates(id, book) {
    const candidates = [];
    const add = (value) => {
      const source = normalizeCoverSource(value);
      if (source && !candidates.includes(source)) candidates.push(source);
    };
    add(book.cover);
    const numeric = String(id || '').match(/(\d{5,})$/);
    if (numeric) {
      const base = `https://book-pic.webnovel.com/bookcover/${numeric[1]}`;
      add(`${base}?imageMogr2/thumbnail/300`);
      add(`${base}?imageMogr2/thumbnail/150`);
      add(base);
    }
    add(`https://book-pic.webnovel.com/bookcover/${encodeURIComponent(id)}`);
    return candidates;
  }

  function loadCoverImage(image, link, sources) {
    image.decoding = 'async';
    let index = 0;
    const tryNext = () => {
      const source = sources[index++];
      if (!source) {
        image.remove();
        link.textContent = 'No cover';
        return;
      }
      image.onerror = tryNext;
      image.src = source;
    };
    tryNext();
  }

  function makeBookCard(id, book) {
    const card = document.createElement('article');
    card.className = 'webnovel-extension-library-card';
    card.dataset.id = id;
    if (book.mark) card.dataset.mark = book.mark;

    const link = document.createElement('a');
    link.href = `https://www.webnovel.com/book/${encodeURIComponent(id)}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'webnovel-extension-library-cover';
    const image = document.createElement('img');
    const sources = coverCandidates(id, book);
    image.alt = '';
    image.loading = 'lazy';
    if (sources.length) loadCoverImage(image, link, sources);
    link.appendChild(image);
    card.appendChild(link);

    const body = document.createElement('div');
    body.className = 'webnovel-extension-library-body';
    const title = document.createElement('a');
    title.href = link.href;
    title.target = '_blank';
    title.rel = 'noopener';
    title.className = 'webnovel-extension-library-title';
    title.textContent = displayTitle(id, book);
    body.appendChild(title);
    const chapter = book.chapter == null ? 0 : Math.max(0, book.chapter);
    addText(body, 'p', `Chapter ${chapter}${book.totalChapters ? ` / ${book.totalChapters}` : ''}`, 'webnovel-extension-library-progress');
    const meter = document.createElement('div');
    meter.className = 'webnovel-extension-library-progress-meter';
    meter.setAttribute('role', 'progressbar');
    const fill = document.createElement('span');
    fill.className = 'webnovel-extension-library-progress-fill';
    if (book.totalChapters > 0) {
      const percent = Math.min(100, Math.max(0, (chapter / book.totalChapters) * 100));
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(book.totalChapters));
      meter.setAttribute('aria-valuenow', String(chapter));
      fill.style.width = `${percent}%`;
    } else {
      meter.setAttribute('aria-valuetext', `Chapter ${chapter}; total chapters unknown`);
      fill.style.width = '0%';
    }
    meter.appendChild(fill);
    body.appendChild(meter);

    const marks = document.createElement('div');
    marks.className = 'webnovel-extension-library-marks';
    MARKS.forEach(([mark, icon]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.action = 'mark';
      button.dataset.mark = mark;
      button.textContent = icon;
      button.title = mark;
      button.classList.toggle('is-active', book.mark === mark);
      marks.appendChild(button);
    });
    const follow = document.createElement('button');
    follow.type = 'button';
    follow.className = 'webnovel-extension-library-follow';
    follow.dataset.action = 'follow';
    follow.textContent = book.followed ? 'Following' : 'Follow';
    marks.appendChild(follow);
    body.appendChild(marks);

    const controls = document.createElement('div');
    controls.className = 'webnovel-extension-library-controls';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'webnovel-extension-library-remove';
    remove.dataset.action = 'remove';
    remove.textContent = 'Remove';
    controls.appendChild(remove);
    body.appendChild(controls);
    card.appendChild(body);
    return card;
  }
  function renderGrid(container, only = null) {
    const filter = only || ((_id, book) => book.mark !== 'block');
    const list = entries().filter(([id, book]) => filter(id, book));
    if (!list.length) {
      addText(container, 'p', 'No saved books yet. Mark a story while browsing.', 'webnovel-extension-library-empty');
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'webnovel-extension-library-grid';
    list.forEach(([id, book]) => grid.appendChild(makeBookCard(id, book)));
    container.appendChild(grid);
  }

  function renderBoard(container) {
    const board = document.createElement('div');
    board.className = 'webnovel-extension-library-board';
    COLUMNS.forEach(([column, label]) => {
      const section = document.createElement('section');
      section.className = 'webnovel-extension-library-column';
      addText(section, 'h2', label);
      const list = document.createElement('div');
      entries().filter(([, book]) => columnFor(book) === column).forEach(([id, book]) => list.appendChild(makeBookCard(id, book)));
      if (!list.children.length) addText(list, 'p', 'Empty', 'webnovel-extension-library-empty');
      section.appendChild(list);
      board.appendChild(section);
    });
    container.appendChild(board);
  }

  function render() {
    if (!active) return;
    if (!root) {
      root = document.createElement('section');
      root.className = 'webnovel-extension-library-root';
      document.body.prepend(root);
    }
    root.replaceChildren();
    const header = document.createElement('header');
    addText(header, 'p', 'YOUR READING DESK', 'webnovel-extension-library-eyebrow');
    addText(header, 'h1', 'My library');
    const tabs = document.createElement('nav');
    tabs.className = 'webnovel-extension-library-tabs';
    [['grid', 'All books'], ['liked', 'Liked'], ['disliked', 'Disliked'], ['blocked', 'Blocked'], ['follow', 'Following']].forEach(([name, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.view = name;
      button.textContent = label;
      button.classList.toggle('is-active', view === name);
      tabs.appendChild(button);
    });
    header.appendChild(tabs);
    root.appendChild(header);
    if (view === 'follow') {
      const tools = document.createElement('div');
      tools.className = 'webnovel-extension-library-follow-tools';
      const check = document.createElement('button');
      check.type = 'button';
      check.dataset.action = 'check-follow';
      check.textContent = 'Check for new chapters';
      tools.appendChild(check);
      addText(tools, 'span', '', 'webnovel-extension-library-follow-status');
      tools.lastChild.dataset.followStatus = '';
      header.appendChild(tools);
    }
    const content = document.createElement('div');
    content.className = 'webnovel-extension-library-content';
    if (view === 'liked') renderGrid(content, (_id, book) => book.mark === 'like');
    else if (view === 'disliked') renderGrid(content, (_id, book) => book.mark === 'dislike');
    else if (view === 'blocked') renderGrid(content, (_id, book) => book.mark === 'block');
    else if (view === 'follow') renderGrid(content, (_id, book) => book.followed && book.mark !== 'block');
    else renderGrid(content);
    root.appendChild(content);
  }

  let sessionSyncStarted = false;

  async function hydrateSessionProgress() {
    if (sessionSyncStarted) return;
    sessionSyncStarted = true;
    const sync = globalThis.WebnovelExtensionLibrarySync;
    if (!sync || typeof sync.sync !== 'function') return;
    const changed = await sync.sync();
    if (changed && active) {
      books = await storage.getBooks();
      render();
    }
  }

  async function hydrateMetadata() {
    const refresh = globalThis.WebnovelExtensionFollowRefresh;
    if (!refresh || typeof refresh.fetchBookMeta !== 'function') return;
    const candidates = entries().filter(([id]) => !metadataAttempts.has(id));
    let changed = false;
    for (const [id, book] of candidates) {
      metadataAttempts.add(id);
      const meta = await refresh.fetchBookMeta(id);
      if (!meta || !active) continue;
      const updates = {
        ...(meta.cover ? { cover: meta.cover } : {}),
        ...(meta.title && titleLooksBad(id, book.title) ? { title: meta.title } : {}),
        ...(meta.totalChapters != null ? { totalChapters: meta.totalChapters } : {}),
      };
      if (
        updates.cover !== undefined && updates.cover !== book.cover ||
        updates.title !== undefined && updates.title !== book.title ||
        updates.totalChapters !== undefined && updates.totalChapters !== book.totalChapters
      ) {
        await storage.updateBook(id, (current) => ({ ...current, ...updates }));
        changed = true;
      }
    }
    if (changed && active) {
      books = await storage.getBooks();
      render();
    }
  }

  async function load() {
    books = await storage.getBooks();
    render();
    await hydrateSessionProgress();
    hydrateMetadata();
  }

  async function update(id, action, value) {
    await storage.updateBook(id, (book) => {
      if (action === 'mark') return state.applyMark(book, value);
      if (action === 'follow') {
        const next = { ...book, followed: !book.followed };
        if (!next.followed) next.freshChapters = 0;
        return state.isWanted(next) ? next : null;
      }
      if (action === 'board') return { ...book, boardCol: value, updatedAt: Date.now() };
      if (action === 'remove') return null;
      return book;
    });
    await load();
  }

  function handleClick(event) {
    const viewButton = event.target.closest && event.target.closest('button[data-view]');
    if (viewButton) {
      view = viewButton.dataset.view;
      render();
      return;
    }
    const button = event.target.closest && event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'check-follow') {
      event.preventDefault();
      if (globalThis.WebnovelExtensionFollowRefresh) globalThis.WebnovelExtensionFollowRefresh.check();
      return;
    }
    const card = button.closest('.webnovel-extension-library-card');
    if (!card) return;
    event.preventDefault();
    update(card.dataset.id, button.dataset.action, button.dataset.mark);
  }

  function handleChange(event) {
    const select = event.target.closest && event.target.closest('select[data-action="board"]');
    const card = select && select.closest('.webnovel-extension-library-card');
    if (card) update(card.dataset.id, 'board', select.value);
  }

  function stop() {
    active = false;
    if (root) root.remove();
    root = null;
  }

  function injectStyle() {
    if (document.getElementById('webnovel-extension-library-style')) return;
    const style = document.createElement('style');
    style.id = 'webnovel-extension-library-style';
    style.textContent = `
      .webnovel-extension-library-root{margin:16px auto;padding:24px;max-width:1280px;background:#14141c;color:#f4f1ea;border:1px solid #363642;border-radius:18px;font:14px/1.4 system-ui,sans-serif;position:relative;z-index:10}
      .webnovel-extension-library-root h1,.webnovel-extension-library-root h2,.webnovel-extension-library-root p{margin:0}
      .webnovel-extension-library-root h1{font:600 30px/1.1 Georgia,serif;margin-bottom:16px}
      .webnovel-extension-library-eyebrow{color:#a9a1ba;font-size:11px;letter-spacing:.16em;margin-bottom:7px!important}
      .webnovel-extension-library-tabs{display:flex;gap:8px;flex-wrap:wrap;overflow-x:auto;padding-bottom:4px}
      .webnovel-extension-library-root button,.webnovel-extension-library-root select{border:1px solid #4b4b58;border-radius:10px;padding:7px 10px;background:#1c1c26;color:inherit;cursor:pointer;transition:background .16s ease,border-color .16s ease,transform .16s ease}
      .webnovel-extension-library-root button:hover,.webnovel-extension-library-root select:hover{border-color:#777789;background:#252532}
      .webnovel-extension-library-root button:active{transform:translateY(1px)}
      .webnovel-extension-library-root button:focus-visible,.webnovel-extension-library-root select:focus-visible{outline:2px solid #ff795f;outline-offset:2px}
      .webnovel-extension-library-root button.is-active{background:#f4f1ea;color:#14141c}
      .webnovel-extension-library-content{margin-top:22px}
      .webnovel-extension-library-follow-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}
      .webnovel-extension-library-follow-status{color:#aaa;font-size:12px}
      .webnovel-extension-library-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));align-items:start;gap:14px}
      .webnovel-extension-library-card{display:flex;align-items:flex-start;gap:12px;padding:12px;background:#1c1c26;border:1px solid #30303b;border-radius:13px;min-height:140px}
      .webnovel-extension-library-cover{width:72px;min-width:72px;height:104px;display:grid;place-items:center;background:#292936;color:#aaa;border-radius:7px;overflow:hidden;text-decoration:none;font-size:11px}
      .webnovel-extension-library-cover img{width:100%;height:100%;object-fit:cover}
      .webnovel-extension-library-body{min-width:0;display:flex;flex-direction:column;gap:8px;flex:1}
      .webnovel-extension-library-title{color:inherit;text-decoration:none;font-weight:600}
      .webnovel-extension-library-progress,.webnovel-extension-library-meta{font-size:12px;color:#aaa}
      .webnovel-extension-library-progress-meter{height:5px;border-radius:999px;background:#343441;overflow:hidden}
      .webnovel-extension-library-progress-fill{display:block;height:100%;width:0;border-radius:inherit;background:#ff795f;transition:width .2s ease}
      .webnovel-extension-library-marks,.webnovel-extension-library-controls{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}
      .webnovel-extension-library-marks button{padding:5px 8px;font-size:12px}
      .webnovel-extension-library-follow{border-color:#6b5d57!important;color:#ffd8cb!important}
      .webnovel-extension-library-controls select{padding:6px 8px;font-size:12px;max-width:130px}
      .webnovel-extension-library-remove{color:#ffaaa0!important;border-color:#694945!important}
      .webnovel-extension-library-board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:start;gap:12px;overflow:auto}
      .webnovel-extension-library-column{min-width:220px;padding:12px;background:#191922;border-radius:12px}
      .webnovel-extension-library-column h2{font-size:15px;margin-bottom:10px}
      .webnovel-extension-library-column .webnovel-extension-library-card{margin-bottom:9px;display:block}
      .webnovel-extension-library-column .webnovel-extension-library-body{display:block}
      .webnovel-extension-library-column .webnovel-extension-library-cover{float:left;margin-right:10px}
      .webnovel-extension-library-empty{color:#858592;padding:18px 0}
      @media(max-width:800px){.webnovel-extension-library-board{grid-template-columns:1fr}.webnovel-extension-library-root{margin:8px;padding:16px}}
    `;
    document.documentElement.appendChild(style);
  }

  function handleRuntime(nextRuntime) {
    runtime = nextRuntime;
    if (!nextRuntime || nextRuntime.route.kind !== 'library') {
      stop();
      return;
    }
    active = true;
    injectStyle();
    load();
  }

  document.addEventListener('click', handleClick, true);
  document.addEventListener('change', handleChange, true);
  document.addEventListener('webnovel-extension-books-changed', () => {
    if (active) load();
  });
  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
