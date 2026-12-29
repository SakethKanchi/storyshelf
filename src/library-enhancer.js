(() => {
  'use strict';

  if (!globalThis.WebnovelExtensionOnRuntime) return;
  const storage = globalThis.WebnovelExtensionStorage;
  const { readLibraryCard, upsert } = globalThis.WebnovelExtensionLibrarySync;
  const STYLE_ID = 'storyshelf-native-library';
  const NATIVE = 'ss-native-library-';
  const { button, icon, paintRibbon, columnsPicker } = globalThis.StoryShelfUI;
  const { ribbonKind } = globalThis.WebnovelBookState;
  const BOOK_LINK = 'a[href*="/book/"]';
  const FILTERS = [['all', 'All'], ['progress', 'In progress'], ['finished', 'Up to date'], ['liked', 'Liked'], ['later', 'Read later']];
  const counts = { progress: 0, finished: 0, liked: 0, later: 0 };
  const SORTS = [['library', 'Library order'], ['title', 'Title A–Z'], ['progress', 'Progress %'], ['left', 'Chapters left'], ['new', 'New chapters first']];
  const byTitle = (a, b) => a.title.localeCompare(b.title);
  const compare = {
    library: (a, b) => a.order - b.order,
    title: byTitle,
    progress: (a, b) => b.percent - a.percent,
    left: (a, b) => a.left === b.left ? 0 : a.left - b.left,
    new: (a, b) => b.fresh - a.fresh,
  };
  const cache = new WeakMap();
  // Read-later books that are not in the WebNovel library get StoryShelf-made cards, shown only under Read later.
  const extras = new Map();
  let records = [];
  let books = {};
  let unsubscribe, entry, list, tools;
  let nextOrder = 0;
  let visible = 0;
  let query = '', filter = 'all', sort = 'library';

  function add(parent, tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return parent.appendChild(node);
  }

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function buildTools() {
    const root = document.createElement('section');
    root.className = `${NATIVE}tools ss-surface`;
    root.setAttribute('aria-label', 'Library tools');
    const row = add(root, 'div', `${NATIVE}row`);
    const searchBox = add(row, 'div', `${NATIVE}search`);
    searchBox.appendChild(icon('search'));
    const search = add(searchBox, 'input', 'ss-input');
    search.type = 'search';
    search.placeholder = 'Search your library';
    search.setAttribute('aria-label', 'Search your library');
    search.dataset.libraryField = 'query';
    search.value = query;
    search.addEventListener('input', () => {
      query = search.value.replace(/\s+/g, ' ').trim();
      apply(false);
    });

    const filters = add(row, 'div', `${NATIVE}filters`);
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter library');
    const buttons = FILTERS.map(([value, label]) => {
      const tab = filters.appendChild(button(label, { size: 'sm', variant: 'ghost', pressed: value === filter }));
      tab.dataset.libraryFilter = value;
      tab.addEventListener('click', () => { filter = value; apply(false); });
      return { tab, value, count: value === 'all' ? null : add(tab, 'span', 'ss-muted ss-num') };
    });
    const picker = add(row, 'select', 'ss-input');
    picker.setAttribute('aria-label', 'Sort library');
    picker.dataset.libraryField = 'sort';
    for (const [value, text] of SORTS) add(picker, 'option', '', text).value = value;
    picker.value = sort;
    picker.addEventListener('change', () => {
      if (picker.value === sort) return;
      sort = picker.value;
      apply(true);
    });
    const columns = row.appendChild(columnsPicker('Cards per row'));
    columns.dataset.libraryField = 'columns';
    columns.value = String(storage.getSettingsSync().libraryColumns || 0);
    columns.addEventListener('change', () => storage.updateSettings({ libraryColumns: Number(columns.value) }));

    const count = add(row, 'p', 'ss-muted ss-num');
    count.setAttribute('role', 'status');
    const clear = row.appendChild(button('Clear', { variant: 'ghost', size: 'sm' }));
    clear.dataset.libraryAction = 'clear';
    clear.addEventListener('click', () => {
      const resort = sort !== 'library';
      query = '';
      if (search.value) search.value = '';
      filter = 'all';
      sort = 'library';
      if (picker.value !== sort) picker.value = sort;
      apply(resort);
    });
    const check = row.appendChild(button('Check for new chapters', { iconName: 'refresh', size: 'sm' }));
    check.dataset.libraryAction = 'check-follow';
    check.addEventListener('click', async () => {
      check.disabled = true;
      try {
        await globalThis.WebnovelExtensionFollowRefresh.check();
      } finally {
        check.disabled = false;
      }
    });

    const status = add(root, 'p', 'ss-muted ss-num');
    status.dataset.followStatus = '';
    status.setAttribute('role', 'status');
    const empty = add(root, 'p', 'ss-muted', 'No books match. Clear filters or try a different search.');
    empty.hidden = true;
    list.parentElement.insertBefore(root, list);
    return { root, count, empty, buttons, columns };
  }

  function makeRecord(card, { body, link, progress, id, title, chapter, totalChapters, hasUpdate }) {
    if (totalChapters != null) progress?.classList.add(`${NATIVE}original`);
    const bottom = add(body, 'div', `${NATIVE}bottom`);
    const meter = add(bottom, 'div', 'ss-meter');
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-label', 'Reading progress');
    const fill = add(meter, 'span');
    const caption = add(bottom, 'p', `${NATIVE}progress ss-muted ss-num`);
    const next = add(bottom, 'a', `${NATIVE}continue ss-btn ss-btn--sm`, 'Continue reading');
    let resume = link;
    for (const anchor of card.querySelectorAll(BOOK_LINK)) {
      if (!/\/book\/[^/?#]+\/(?:\d+|[^/?#]+_\d+)(?:[/?#]|$)/i.test(anchor.getAttribute('href'))) continue;
      resume = anchor;
      break;
    }
    next.href = resume.getAttribute('href');
    next.target = resume.target || '_self';
    next.rel = resume.rel || 'noopener';
    return { card, link, id, title, lowerTitle: title.toLocaleLowerCase(), chapter, totalChapters, hasUpdate, progress, bottom, meter, fill,
      caption, next, showing: false, fresh: 0, order: nextOrder++ };
  }

  function makeExtra(id, book) {
    const card = document.createElement('li');
    card.className = `g_col ${NATIVE}extra`;
    const body = add(card, 'div', 'm-book');
    const link = add(body, 'a', 'c_000');
    link.href = book.comicPath || `/book/${encodeURIComponent(id)}`;
    const thumb = add(link, 'i', 'g_thumb');
    if (book.cover) {
      const image = add(thumb, 'img');
      image.alt = '';
      image.src = book.cover;
    }
    const title = book.title || 'Untitled';
    add(link, 'h3', '', title);
    card.hidden = true;
    list.appendChild(card);
    const record = makeRecord(card, { body, link, progress: null, id, title, chapter: null, totalChapters: null, hasUpdate: false });
    record.extra = true;
    setText(record.next, book.chapter ? 'Continue reading' : 'Start reading');
    cache.set(card, record);
    return record;
  }

  function syncExtras() {
    if (!list) return false;
    const native = new Set();
    for (const record of records) if (!record.extra) native.add(record.id);
    let changed = false;
    for (const [id, record] of extras) {
      if (books[id]?.readLater && !native.has(id) && record.card.parentElement === list) continue;
      removeRecord(record);
      extras.delete(id);
      changed = true;
    }
    if (changed) records = records.filter((record) => !record.extra || extras.get(record.id) === record);
    for (const [id, book] of Object.entries(books)) {
      if (!book?.readLater || native.has(id) || extras.has(id)) continue;
      const record = makeExtra(id, book);
      extras.set(id, record);
      records.push(record);
      changed = true;
    }
    return changed;
  }

  function paintProgress(record, book) {
    const total = Math.max(record.totalChapters || 0, book?.totalChapters || 0);
    const chapter = Math.max(0, record.chapter ?? book?.chapter ?? 0);
    if (chapter === record.shownChapter && total === record.shownTotal) return;
    record.shownChapter = chapter;
    record.shownTotal = total;
    record.left = total ? Math.max(0, total - chapter) : Infinity;
    record.percent = total ? Math.min(100, chapter / total * 100) : 0;
    const { meter } = record;
    setText(record.caption, `Chapter ${chapter}${total ? ` of ${total}` : ''}`);
    record.fill.style.width = `${record.percent}%`;
    meter.dataset.done = String(record.left === 0);
    if (total) {
      meter.removeAttribute('aria-valuetext');
      meter.setAttribute('aria-valuemax', total);
      meter.setAttribute('aria-valuenow', Math.min(chapter, total));
    } else {
      meter.removeAttribute('aria-valuemax');
      meter.removeAttribute('aria-valuenow');
      meter.setAttribute('aria-valuetext', `Chapter ${chapter}; total chapters unknown`);
    }
  }

  function apply(resort, start = 0) {
    if (!tools) return;
    const needle = query.toLocaleLowerCase();
    for (let i = start; i < records.length; i++) {
      const record = records[i];
      const { card, id, lowerTitle, next } = record;
      const book = books[id];
      paintProgress(record, book);
      const { left, extra } = record;
      const reading = !extra && record.shownChapter > 0 && left > 0;
      const finished = !extra && left === 0;
      const liked = !extra && book?.mark === 'like';
      const later = !!book?.readLater;
      counts.progress += Number(reading) - Number(record.reading || false);
      counts.finished += Number(finished) - Number(record.finished || false);
      counts.liked += Number(liked) - Number(record.liked || false);
      counts.later += Number(later) - Number(record.later || false);
      record.reading = reading;
      record.finished = finished;
      record.liked = liked;
      record.later = later;
      const thumb = record.link.querySelector('.g_thumb') || record.link;
      // Every book here is being read, so the ribbon shows only following, liked or read later.
      const kind = book ? ribbonKind({ ...book, chapter: null }) : null;
      if (kind !== (record.ribbon?.dataset.kind ?? null)) {
        if (!kind) {
          record.ribbon.remove();
          record.ribbon = null;
        } else {
          if (!record.ribbon) {
            record.ribbon = add(thumb, 'span', 'ss-ribbon');
            // Drop in only when the reader changes a book, not on page load.
            if (record.painted) record.ribbon.dataset.drop = '';
          }
          paintRibbon(record.ribbon, kind);
        }
      }
      record.painted = true;
      const fresh = record.hasUpdate && record.shownTotal ? left : book?.freshChapters || Number(record.hasUpdate);
      if (record.fresh !== fresh) {
        record.fresh = fresh;
        if (fresh) {
          record.badge ??= add(thumb, 'span', `${NATIVE}new ss-badge ss-badge--accent`);
          setText(record.badge, `${fresh} new chapter${fresh === 1 ? '' : 's'}`);
        } else {
          record.badge?.remove();
          record.badge = null;
        }
        setText(next, fresh ? 'Read new chapters' : 'Continue reading');
      }
      const show = (!needle || lowerTitle.includes(needle)) && (filter === 'later' ? later : !extra && (filter === 'all'
        || filter === 'progress' && reading || filter === 'finished' && finished || filter === 'liked' && liked));
      if (card.hidden === show) card.hidden = !show;
      if (show !== record.showing) {
        record.showing = show;
        visible += show ? 1 : -1;
      }
    }
    if (resort) {
      const primary = compare[sort];
      records.sort((a, b) => primary(a, b) || (sort !== 'title' && byTitle(a, b)) || a.order - b.order);
      let next = null;
      const children = list.children;
      for (let i = children.length - 1; i >= 0 && !cache.has(children[i]); i--) next = children[i];
      for (let i = records.length - 1; i >= 0; i--) {
        const { card } = records[i];
        let sibling = card.nextElementSibling;
        while (sibling && sibling !== next && !cache.has(sibling)) sibling = sibling.nextElementSibling;
        if (sibling !== next) {
          if (list.moveBefore) list.moveBefore(card, next);
          else list.insertBefore(card, next);
        }
        next = card;
      }
    }
    const total = filter === 'later' ? counts.later : records.length - extras.size;
    setText(tools.count, `${visible === total ? total : `${visible} of ${total}`} ${total === 1 ? 'book' : 'books'}`);
    if (tools.empty.hidden !== !!visible) tools.empty.hidden = !!visible;
    for (const { tab, value, count } of tools.buttons) {
      const pressed = String(value === filter);
      if (tab.getAttribute('aria-pressed') !== pressed) tab.setAttribute('aria-pressed', pressed);
      if (count) setText(count, String(counts[value]));
    }
  }

  function removeRecord({ card, progress, bottom, ribbon, badge, showing, reading, finished, liked, later, extra }) {
    if (showing) visible--;
    if (reading) counts.progress--;
    if (finished) counts.finished--;
    if (liked) counts.liked--;
    if (later) counts.later--;
    cache.delete(card);
    if (extra) return card.remove();
    if (card.hidden) card.hidden = false;
    progress?.classList.remove(`${NATIVE}original`);
    bottom.remove();
    ribbon?.remove();
    badge?.remove();
  }

  async function refreshBooks() {
    const subscription = unsubscribe;
    const latest = await storage.getBooks();
    if (!subscription || subscription !== unsubscribe) return;
    books = latest;
    syncExtras();
    apply(true);
  }

  function scan() {
    if (!entry?.isConnected) {
      const heading = [...document.querySelectorAll('h1, h2, [class*="library-title"], [class*="library-header"]')]
        .find((el) => /library|shelf|books/i.test(el.textContent));
      entry = button('Open StoryShelf library', { iconName: 'book', size: 'sm' });
      entry.classList.add(`${NATIVE}entry`);
      (heading?.parentElement || document.body).appendChild(entry);
      entry.addEventListener('click', () => {
        entry.focus();
        globalThis.StoryShelfLibrary.open();
      });
    }
    if (!list?.isConnected) {
      records.forEach(removeRecord);
      records = [];
      extras.clear();
      tools?.root.remove();
      tools = null;
      list = document.querySelector('ul.g_row.lib-books');
      if (!list) return;
      tools = buildTools();
    }
    let start = 0;
    for (const record of records) {
      if (record.card.parentElement === list && record.link.isConnected) records[start++] = record;
      else removeRecord(record);
    }
    const removed = start !== records.length;
    if (removed) records.length = start;
    let entries;
    for (const card of list.children) {
      if (!card.matches('li.g_col') || cache.has(card)) continue;
      const entry = readLibraryCard(card);
      if (!entry) continue;
      const record = makeRecord(card, entry);
      cache.set(card, record);
      records.push(record);
      (entries ??= new Map()).set(entry.id, entry);
    }
    if (!entries && !removed) return;
    const extrasChanged = syncExtras();
    apply(!!entries || extrasChanged, extrasChanged ? 0 : start);
    if (entries) upsert(entries);
  }

  const css = `
    html[data-webnovel-tagfilter="library"], html[data-webnovel-tagfilter="library"] :is(body,.page,.footer_auto) { width:100%!important;min-width:0!important }
    html[data-webnovel-tagfilter="library"] :is(.g_sub_hd .g_wrap,.j_lib_books.lib-books-wrap) { width:min(100% - 32px,980px)!important;max-width:980px!important;box-sizing:border-box!important;margin-inline:auto!important }
    html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px;width:100%!important;max-width:980px!important;box-sizing:border-box!important;margin:0 auto 48px!important;padding:0 16px!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books > li.g_col { position:relative;display:flex!important;flex-direction:column;float:none!important;width:auto!important;margin:0!important;padding:12px!important;box-sizing:border-box;border:0!important;border-radius:var(--ss-r-lg);background:var(--ss-surface);color:var(--ss-text) }
    html[data-webnovel-tagfilter="library"] ul.lib-books h3 { color:var(--ss-text)!important;font:600 14px/1.25 var(--ss-font)!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books > li[hidden] { display:none!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books :is(li,.m-book) { height:auto!important;min-height:0!important;overflow:visible!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books .m-book > a.c_000 { height:auto!important;text-decoration:none!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books h3 { display:-webkit-box!important;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.25!important;height:2.5em!important;overflow:hidden }
    html[data-webnovel-tagfilter="library"] ul.lib-books > li._update::before { content:none!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books .g_thumb { position:relative!important;display:block!important;width:100%!important;height:auto!important;aspect-ratio:3/4!important;margin-bottom:8px!important;overflow:hidden!important;border-radius:var(--ss-r-md)!important;background:var(--ss-surface-2)!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books .g_thumb img { display:block!important;width:100%!important;height:100%!important;object-fit:cover!important }
    html[data-webnovel-tagfilter="library"] ul.lib-books .g_thumb > .ss-ribbon { inset-inline-end:10px }
    .${NATIVE}tools { margin:0 16px 24px;padding:8px 12px;border:0;border-radius:var(--ss-r-lg);box-shadow:none;color:var(--ss-text);font:13px/1.4 var(--ss-font) }
    .${NATIVE}tools .ss-btn, .${NATIVE}tools select { border-color:transparent }
    .${NATIVE}tools select { border-radius:999px }
    .${NATIVE}tools [data-library-action="check-follow"], .${NATIVE}entry { background:var(--ss-surface-2);border-color:transparent }
    .${NATIVE}row,.${NATIVE}filters { display:flex;flex-wrap:wrap;align-items:center;gap:8px }
    .${NATIVE}filters { gap:4px;padding:4px;border:0;border-radius:999px;background:var(--ss-surface-2) }
    .${NATIVE}search { position:relative;flex:1 1 136px }
    .${NATIVE}search .ss-icon { position:absolute;inset:8px auto auto 12px;color:var(--ss-text-2);pointer-events:none }
    .${NATIVE}search > input { width:100%;padding-inline-start:36px;border-radius:999px }
    .${NATIVE}filters .ss-btn { gap:4px }
    .${NATIVE}tools p { margin:0 }
    .${NATIVE}tools > p:not(:empty):not([hidden]) { margin-top:8px }
    .${NATIVE}entry { margin:8px 0 8px 12px }
    ul.lib-books > li > .m-book { flex:1;display:flex;flex-direction:column }
    .${NATIVE}original { display:none!important }
    .${NATIVE}bottom { display:grid;justify-items:start;gap:4px;margin-top:auto;padding-top:8px;font:12px/1.4 var(--ss-font) }
    .${NATIVE}bottom > .ss-meter { width:100% }
    .${NATIVE}bottom > p { margin:0 }
    .${NATIVE}continue { text-decoration:none;max-width:100%;border-color:transparent;background:var(--ss-accent-soft);color:var(--ss-accent-text) }
    .${NATIVE}continue:hover { background:var(--ss-accent);color:var(--ss-accent-ink) }
    .${NATIVE}new { position:absolute;inset:auto auto 8px 8px }
    @media(min-width:861px) { html[data-ss-lib-cols][data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns:repeat(var(--ss-lib-cols),minmax(0,1fr)) } }
    @media(max-width:1100px) { html:not([data-ss-lib-cols])[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns:repeat(5,minmax(0,1fr)) } }
    @media(max-width:860px) { html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns:repeat(4,minmax(0,1fr)) } }
    @media(max-width:620px) {
      html[data-webnovel-tagfilter="library"] :is(.g_sub_hd .g_wrap,.j_lib_books.lib-books-wrap) { width:calc(100% - 24px)!important }
      .${NATIVE}tools { margin-inline:8px }
      html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns:repeat(3,minmax(0,1fr));gap:24px 12px;padding:0 8px!important }
      html[data-webnovel-tagfilter="library"] .g_header .g_wrap { width:100%!important;max-width:none!important;min-width:0!important;box-sizing:border-box!important;padding:0 12px!important }
      html[data-webnovel-tagfilter="library"] .g_header .g_wrap > nav { display:none!important }
      html[data-webnovel-tagfilter="library"] .g_header .g_wrap > .fr { width:auto!important;min-width:0!important;margin-left:auto!important }
      html[data-webnovel-tagfilter="library"] .g_footer_main { display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:24px 16px!important;width:100%!important;min-width:0!important;padding:28px 20px!important;box-sizing:border-box!important }
      html[data-webnovel-tagfilter="library"] .g_footer_main > .g_col { width:auto!important;float:none!important;margin:0!important }
      html[data-webnovel-tagfilter="library"] .g_footer_main > .g_ft_col_first { grid-column:1/-1 }
    }
    @media(max-width:430px) { html[data-webnovel-tagfilter="library"] ul.g_row.lib-books { grid-template-columns:repeat(2,minmax(0,1fr)) } }
  `;

  document.addEventListener('webnovel-extension-books-changed', () => { if (unsubscribe) refreshBooks(); });
  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    if (runtime?.route.kind === 'library') {
      // The Library dialog has its own picker for the same setting.
      const columns = String(runtime.settings?.libraryColumns || 0);
      if (tools && tools.columns.value !== columns) tools.columns.value = columns;
      if (unsubscribe) return;
      globalThis.WebnovelExtensionAddStyle(STYLE_ID, css);
      unsubscribe = globalThis.WebnovelExtensionOnDomChange(scan);
      scan();
      refreshBooks();
    } else if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
      records.forEach(removeRecord);
      records = [];
      extras.clear();
      tools?.root.remove();
      entry?.remove();
      tools = entry = list = null;
      document.getElementById(STYLE_ID)?.remove();
    }
  });
})();
