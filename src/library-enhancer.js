(() => {
  'use strict';

  if (typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  const storage = globalThis.WebnovelExtensionStorage;
  const bookState = globalThis.WebnovelBookState;
  const STYLE_ID = 'webnovel-extension-native-library-style';
  const ROOT_CLASS = 'webnovel-extension-native-library-tools';
  const CARD_SELECTOR = 'ul.lib-books > li';
  const state = { query: '', filter: 'all', sort: 'recent' };
  const order = new WeakMap();
  const enhancedCards = new Set();
  let libraryBooks = {};
  let booksLoaded = false;
  let booksPromise = null;
  let nextOrder = 0;
  let active = false;
  let root = null;
  let observer = null;
  let scheduled = false;
  let mutating = false;

  function normalize(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function count(value) {
    const number = Number(String(value || '').replace(/,/g, ''));
    return Number.isFinite(number) ? number : null;
  }
  function bookIdFromLink(link) {
    const match = String(link?.getAttribute('href') || '').match(/\/book\/([^/?#]+)/i);
    if (!match) return null;
    return bookState?.canonicalBookId ? bookState.canonicalBookId(match[1]) : match[1];
  }

  function loadBooks() {
    if (!storage || typeof storage.getBooks !== 'function' || booksLoaded || booksPromise) return;
    booksPromise = storage.getBooks().then((books) => {
      libraryBooks = books || {};
      booksLoaded = true;
      booksPromise = null;
      if (active) render();
    }).catch(() => {
      booksLoaded = true;
      booksPromise = null;
    });
  }


  function cardRecords(list) {
    return [...list.children]
      .filter((card) => card.matches && card.matches(CARD_SELECTOR))
      .map((card) => {
        if (!order.has(card)) order.set(card, nextOrder++);
        const link = card.querySelector('a[href*="/book/"]');
        const id = bookIdFromLink(link);
        const title = normalize(card.querySelector('h3')?.textContent || link?.getAttribute('title'));
        const progressText = normalize(card.querySelector('strong')?.textContent);
        const match = progressText.match(/(\d[\d,]*)\s*\/\s*(\d[\d,]*)/);
        const chapter = match ? count(match[1]) : null;
        const total = match ? count(match[2]) : null;
        const percent = chapter != null && total > 0 ? Math.min(100, (chapter / total) * 100) : 0;
        return { card, id, book: id ? libraryBooks[id] : null, link, title, chapter, total, percent, originalOrder: order.get(card) };
      });
  }

  function addControl(parent, tag, text, className) {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    parent.appendChild(element);
    return element;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      html[data-webnovel-tagfilter="library"] {
        width: 100% !important;
        min-width: 0 !important;
      }
      html[data-webnovel-tagfilter="library"] body,
      html[data-webnovel-tagfilter="library"] .page,
      html[data-webnovel-tagfilter="library"] .footer_auto {
        width: 100% !important;
        min-width: 0 !important;
      }
      html[data-webnovel-tagfilter="library"] .g_sub_hd .g_wrap,
      html[data-webnovel-tagfilter="library"] .j_lib_books.lib-books-wrap {
        width: min(100% - 32px, 980px) !important;
        max-width: 980px !important;
        box-sizing: border-box !important;
        margin-left: auto !important;
        margin-right: auto !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books {
        display: grid !important;
        grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
        gap: 32px 20px !important;
        width: 100% !important;
        max-width: 980px !important;
        box-sizing: border-box !important;
        margin: 0 auto !important;
        padding: 0 20px !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books > li.g_col {
        display: block !important;
        float: none !important;
        width: auto !important;
        margin: 0 !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books > li[hidden] {
        display: none !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .m-book > a.c_000 {
        height: auto !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .m-book .g_thumb {
        display: block !important;
        width: 100% !important;
        height: auto !important;
        aspect-ratio: 150 / 199 !important;
        margin-bottom: 10px !important;
        overflow: hidden !important;
        border-radius: 8px !important;
        background: #f1f2f6 !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .m-book .g_thumb img {
        display: block !important;
        width: 100% !important;
        height: 100% !important;
        object-fit: cover !important;
      }
      .${ROOT_CLASS} {
        width: min(100% - 32px, 940px);
        box-sizing: border-box;
        margin: 0 auto 28px;
        padding: 16px 20px;
        border: 1px solid #e1e4ee;
        border-radius: 12px;
        background: #fff;
        color: #121217;
        box-shadow: 0 8px 24px rgb(41 55 102 / 8%);
        font: 14px/1.4 Archivo, system-ui, sans-serif;
      }
      .${ROOT_CLASS} * { box-sizing: border-box; }
      .${ROOT_CLASS}-header,
      .${ROOT_CLASS}-controls,
      .${ROOT_CLASS}-filters,
      .${ROOT_CLASS}-header-actions {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .${ROOT_CLASS}-header { justify-content: space-between; gap: 20px; flex-wrap: wrap; }
      .${ROOT_CLASS}-header-actions { justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-left: auto; }
      .${ROOT_CLASS}-eyebrow {
        margin: 0 0 3px;
        color: #66708a;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .12em;
        text-transform: uppercase;
      }
      .${ROOT_CLASS}-summary { margin: 0; font-size: 18px; font-weight: 700; }
      .${ROOT_CLASS}-clear,
      .${ROOT_CLASS}-check,
      .${ROOT_CLASS}-filter,
      .${ROOT_CLASS}-sort,
      .${ROOT_CLASS}-search {
        border: 1px solid #d8dce7;
        border-radius: 8px;
        background: #fff;
        color: #202332;
        font: inherit;
      }
      .${ROOT_CLASS}-clear,
      .${ROOT_CLASS}-check,
      .${ROOT_CLASS}-filter { cursor: pointer; }
      .${ROOT_CLASS}-clear { padding: 7px 10px; color: #3d56b8; }
      .${ROOT_CLASS}-check { padding: 7px 10px; color: #3d56b8; }
      .${ROOT_CLASS}-check:disabled { cursor: wait; opacity: .65; }
      .${ROOT_CLASS}-controls { margin-top: 14px; align-items: stretch; }
      .${ROOT_CLASS}-search-label,
      .${ROOT_CLASS}-sort-label { display: grid; gap: 5px; flex: 1 1 220px; color: #66708a; font-size: 12px; font-weight: 600; }
      .${ROOT_CLASS}-search,
      .${ROOT_CLASS}-sort { width: 100%; min-height: 36px; padding: 8px 10px; }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books > li,
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .m-book {
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-has-new {
        position: relative !important;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-has-new .g_thumb {
        box-shadow: 0 0 0 2px #4c62cb;
      }
      .${ROOT_CLASS}-filters { flex: 0 0 auto; align-items: end; flex-wrap: wrap; }
      .${ROOT_CLASS}-filter { min-height: 36px; padding: 8px 11px; }
      .${ROOT_CLASS}-filter.is-active { border-color: #3d56b8; background: #eef1ff; color: #263d9e; }
      .${ROOT_CLASS}-status { margin: 12px 0 0; color: #66708a; font-size: 12px; }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-meter {
        height: 4px;
        margin: 7px 0 5px;
        overflow: hidden;
        border-radius: 999px;
        background: #e8eaf1;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-meter-fill {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: #4e63d2;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-new {
        display: inline-flex;
        width: fit-content;
        margin: 2px 0 6px;
        padding: 3px 7px;
        border-radius: 6px;
        background: #eef1ff;
        color: #334bb0;
        font-size: 11px;
        font-weight: 700;
        line-height: 1.2;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-continue {
        display: inline-block;
        margin-top: 2px;
        color: #3d56b8;
        font-size: 12px;
        font-weight: 600;
        text-decoration: none;
      }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books .webnovel-extension-native-continue:hover { text-decoration: underline; }
      .${ROOT_CLASS}-empty { margin: 16px 0 0; color: #66708a; }
      @media (max-width: 1100px) {
        html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
      }
      @media (max-width: 860px) {
        html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
        .${ROOT_CLASS}-controls { flex-wrap: wrap; }
        .${ROOT_CLASS}-filters { flex-basis: 100%; }
      }
      @media (max-width: 620px) {
        html[data-webnovel-tagfilter="library"] .g_sub_hd .g_wrap,
        html[data-webnovel-tagfilter="library"] .j_lib_books.lib-books-wrap,
        .${ROOT_CLASS} { width: calc(100% - 24px) !important; }
        html[data-webnovel-tagfilter="library"] ul.g_row.lib-books {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 24px 14px !important;
          padding: 0 12px !important;
        }
        html[data-webnovel-tagfilter="library"] .g_header .g_wrap {
          width: 100% !important;
          max-width: none !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
          padding: 0 12px !important;
        }
        html[data-webnovel-tagfilter="library"] .g_header .g_wrap > nav {
          display: none !important;
        }
        html[data-webnovel-tagfilter="library"] .g_header .g_wrap > .fr {
          width: auto !important;
          min-width: 0 !important;
          margin-left: auto !important;
        }
        html[data-webnovel-tagfilter="library"] .g_footer_main {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 24px 16px !important;
          width: 100% !important;
          min-width: 0 !important;
          padding: 28px 20px !important;
          box-sizing: border-box !important;
        }
        html[data-webnovel-tagfilter="library"] .g_footer_main > .g_col {
          width: auto !important;
          float: none !important;
          margin: 0 !important;
        }
        html[data-webnovel-tagfilter="library"] .g_footer_main > .g_ft_col_first {
          grid-column: 1 / -1;
        }
        .${ROOT_CLASS} { padding: 14px; }
        .${ROOT_CLASS}-header { align-items: flex-start; }
        .${ROOT_CLASS}-header-actions { width: 100%; justify-content: flex-end; }
        .${ROOT_CLASS}-summary { font-size: 16px; }
        .${ROOT_CLASS}-controls { display: grid; }
        .${ROOT_CLASS}-filters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
        .${ROOT_CLASS}-filter { padding: 8px 5px; font-size: 12px; }
      }
      @media (max-width: 430px) {
        html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      }
    `;
    document.documentElement.appendChild(style);
  }

  function ensureRoot(list) {
    if (!root || !root.isConnected || root.parentElement !== list.parentElement) {
      root = document.createElement('section');
      root.className = ROOT_CLASS;
      root.setAttribute('aria-label', 'Library tools');
      list.parentElement.insertBefore(root, list);
    }
    if (root.children.length) return;

    const header = addControl(root, 'div', '', `${ROOT_CLASS}-header`);
    const heading = addControl(header, 'div', '', `${ROOT_CLASS}-heading`);
    addControl(heading, 'p', 'YOUR READING DESK', `${ROOT_CLASS}-eyebrow`);
    addControl(heading, 'p', '', `${ROOT_CLASS}-summary`);
    const headerActions = addControl(header, 'div', '', `${ROOT_CLASS}-header-actions`);
    const clear = addControl(headerActions, 'button', 'Clear', `${ROOT_CLASS}-clear`);
    clear.type = 'button';
    clear.dataset.libraryAction = 'clear';
    const check = addControl(headerActions, 'button', 'Check for new chapters', `${ROOT_CLASS}-check`);
    check.type = 'button';
    check.dataset.libraryAction = 'check-follow';

    const controls = addControl(root, 'div', '', `${ROOT_CLASS}-controls`);
    const searchLabel = addControl(controls, 'label', '', `${ROOT_CLASS}-search-label`);
    searchLabel.appendChild(document.createTextNode('Search your library'));
    const search = addControl(searchLabel, 'input', '', `${ROOT_CLASS}-search`);
    search.type = 'search';
    search.placeholder = 'Title or series';
    search.autocomplete = 'off';
    search.dataset.libraryField = 'query';

    const filters = addControl(controls, 'div', '', `${ROOT_CLASS}-filters`);
    [['all', 'All'], ['progress', 'In progress'], ['finished', 'Up to date'], ['liked', 'Liked']].forEach(([value, label]) => {
      const button = addControl(filters, 'button', label, `${ROOT_CLASS}-filter`);
      button.type = 'button';
      button.dataset.libraryFilter = value;
    });

    const sortLabel = addControl(controls, 'label', '', `${ROOT_CLASS}-sort-label`);
    sortLabel.appendChild(document.createTextNode('Sort by'));
    const sort = addControl(sortLabel, 'select', '', `${ROOT_CLASS}-sort`);
    [['recent', 'Recently read'], ['title', 'Title A–Z'], ['progress', 'Progress']].forEach(([value, label]) => {
      const option = addControl(sort, 'option', label, '');
      option.value = value;
    });
    sort.dataset.libraryField = 'sort';

    const status = addControl(root, 'p', '', `${ROOT_CLASS}-status`);
    status.dataset.followStatus = '';
    root.addEventListener('click', handleClick);
    root.addEventListener('input', handleInput);
    root.addEventListener('change', handleInput);
  }

  function updateRoot(records, visible) {
    const summary = root.querySelector(`.${ROOT_CLASS}-summary`);
    const status = root.querySelector(`.${ROOT_CLASS}-status`);
    const search = root.querySelector('[data-library-field="query"]');
    const sort = root.querySelector('[data-library-field="sort"]');
    const inProgress = records.filter((record) => record.chapter != null && record.total > 0 && record.chapter < record.total).length;
    const finished = records.filter((record) => record.chapter != null && record.total > 0 && record.chapter >= record.total).length;
    summary.textContent = `${records.length} books · ${inProgress} in progress · ${finished} up to date`;
    status.textContent = visible.length === records.length ? `Showing all ${records.length} books` : `Showing ${visible.length} of ${records.length} books`;
    search.value = state.query;
    root.querySelectorAll('[data-library-filter]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.libraryFilter === state.filter);
      button.setAttribute('aria-pressed', button.dataset.libraryFilter === state.filter ? 'true' : 'false');
    });
  }

  function enhanceCard(record) {
    const { card, book, link, chapter, total, percent } = record;
    if (!link) return;
    const body = card.querySelector('.m-book') || card;
    const freshChapters = Number(book?.freshChapters) || 0;
    card.classList.toggle('webnovel-extension-native-has-new', freshChapters > 0);
    let badge = body.querySelector('.webnovel-extension-native-new');
    if (freshChapters > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'webnovel-extension-native-new';
        const title = body.querySelector('.webnovel-extension-native-continue');
        if (title) title.insertAdjacentElement('beforebegin', badge);
        else body.appendChild(badge);
      }
      badge.textContent = `${freshChapters} new chapter${freshChapters === 1 ? '' : 's'}`;
    } else {
      badge?.remove();
    }

    let meter = body.querySelector('.webnovel-extension-native-meter');
    if (!meter) {
      meter = document.createElement('div');
      meter.className = 'webnovel-extension-native-meter';
      meter.setAttribute('role', 'progressbar');
      const fill = document.createElement('span');
      fill.className = 'webnovel-extension-native-meter-fill';
      meter.appendChild(fill);
      const progress = body.querySelector('strong');
      if (progress) progress.insertAdjacentElement('afterend', meter);
      else body.appendChild(meter);
    }
    const fill = meter.querySelector('.webnovel-extension-native-meter-fill');
    fill.style.width = `${percent}%`;
    if (chapter != null && total > 0) {
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', String(total));
      meter.setAttribute('aria-valuenow', String(chapter));
      meter.setAttribute('aria-label', `Progress: chapter ${chapter} of ${total}`);
    } else {
      meter.setAttribute('aria-valuetext', 'Chapter progress unavailable');
    }

    let continueLink = body.querySelector('.webnovel-extension-native-continue');
    if (!continueLink) {
      continueLink = document.createElement('a');
      continueLink.className = 'webnovel-extension-native-continue';
      body.appendChild(continueLink);
    }
    continueLink.textContent = freshChapters > 0 ? 'Read new chapters' : 'Continue reading';
    continueLink.href = link.getAttribute('href') || link.href;
    continueLink.target = link.target || '_self';
    continueLink.rel = link.rel || 'noopener';
    enhancedCards.add(card);
  }

  function apply(list) {
    const records = cardRecords(list);
    const filtered = records.filter((record) => {
      const query = state.query.toLocaleLowerCase();
      const matchesQuery = !query || record.title.toLocaleLowerCase().includes(query);
      const matchesFilter = state.filter === 'all'
        || (state.filter === 'progress' && record.chapter != null && record.total > 0 && record.chapter < record.total)
        || (state.filter === 'finished' && record.chapter != null && record.total > 0 && record.chapter >= record.total)
        || (state.filter === 'liked' && record.book?.mark === 'like');
      return matchesQuery && matchesFilter;
    });
    const visibleIds = new Set(filtered.map((record) => record.card));
    const sorted = [...records].sort((left, right) => {
      if (state.sort === 'title') return left.title.localeCompare(right.title);
      if (state.sort === 'progress') return right.percent - left.percent || left.title.localeCompare(right.title);
      return left.originalOrder - right.originalOrder;
    });

    mutating = true;
    sorted.forEach((record) => {
      record.card.hidden = !visibleIds.has(record.card);
      enhanceCard(record);
    });
    if (sorted.some((record, index) => list.children[index] !== record.card)) list.append(...sorted.map((record) => record.card));
    mutating = false;

    updateRoot(records, filtered);
    let empty = root.querySelector(`.${ROOT_CLASS}-empty`);
    if (!filtered.length) {
      if (!empty) empty = addControl(root, 'p', 'No books match this view.', `${ROOT_CLASS}-empty`);
    } else if (empty) {
      empty.remove();
    }
  }

  function render() {
    if (!active) return;
    const list = [...document.querySelectorAll('ul.lib-books')].find((candidate) => candidate.querySelector('h3'));
    if (!list) return;
    loadBooks();
    ensureStyles();
    ensureRoot(list);
    apply(list);
  }

  function scheduleRender() {
    if (!active || scheduled) return;
    scheduled = true;
    (globalThis.requestIdleCallback || ((callback) => setTimeout(callback, 0)))(() => {
      scheduled = false;
      render();
    }, { timeout: 1000 });
  }
  function handleClick(event) {
    const filter = event.target.dataset?.libraryFilter
      ? event.target
      : (event.target.closest && event.target.closest('[data-library-filter]'));
    if (filter) {
      state.filter = filter.dataset.libraryFilter;
      scheduleRender();
      return;
    }
    const action = event.target.dataset?.libraryAction
      ? event.target
      : (event.target.closest && event.target.closest('[data-library-action]'));
    if (!action) return;
    if (action.dataset.libraryAction === 'clear') {
      state.query = '';
      state.filter = 'all';
      state.sort = 'recent';
      scheduleRender();
      return;
    }
    if (action.dataset.libraryAction === 'check-follow') {
      const refresh = globalThis.WebnovelExtensionFollowRefresh;
      if (!refresh || typeof refresh.check !== 'function') return;
      action.disabled = true;
      action.textContent = 'Checking…';
      Promise.resolve(refresh.check()).catch(() => {}).finally(() => {
        action.disabled = false;
        action.textContent = 'Check for new chapters';
      });
    }
  }

  function handleInput(event) {
    const field = event.target.closest && event.target.closest('[data-library-field]');
    if (!field) return;
    if (field.dataset.libraryField === 'query') state.query = normalize(field.value);
    if (field.dataset.libraryField === 'sort') state.sort = field.value;
    scheduleRender();
  }

  function cleanup() {
    enhancedCards.forEach((card) => {
      card.hidden = false;
      card.classList.toggle('webnovel-extension-native-has-new', false);
      card.querySelector('.webnovel-extension-native-meter')?.remove();
      card.querySelector('.webnovel-extension-native-new')?.remove();
      card.querySelector('.webnovel-extension-native-continue')?.remove();
    });
    enhancedCards.clear();
    root?.remove();
    root = null;
    document.getElementById(STYLE_ID)?.remove();
  }

  function stop() {
    active = false;
    scheduled = false;
    observer?.disconnect();
    observer = null;
    cleanup();
  }

  function handleRuntime(runtime) {
    if (!runtime || runtime.route.kind !== 'library') {
      stop();
      return;
    }
    active = true;
    scheduleRender();
    if (!observer && document.body && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => { if (!mutating) scheduleRender(); });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  document.addEventListener('webnovel-extension-books-changed', () => {
    if (!active) return;
    booksLoaded = false;
    loadBooks();
    scheduleRender();
  });
  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
