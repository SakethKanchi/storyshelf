(() => {
  'use strict';

  const COMIC_LINK = 'a[href*="/comic/"]';
  const TITLE_LINK = `a[href*="/book/"],${COMIC_LINK}`;
  const DETAIL_HEADING = 'h1, h2, [class*="book-name"], [class*="book-title"]';
  const NON_RESULTS = '.g_header,.g_footer,header,footer,.g_search_modal,.cha-modal';
  const common = '.g_book_item,.g_col,[data-report-dt="cbid"],li._thumb_hover,li.fl,li[class*="g_col"],[class*="shelf"] li';
  const selectors = {
    stories: `${common},section.g_hr`,
    tags: `${common},[class*="story-item"],[class*="book-item"]`,
    ranking: `${common},section.g_hr,[class*="ranking"] [class*="book"]`,
    search: `${common},.j_result_wrap li,[class*="search"] [class*="book"]`,
    genre: `${common},[class*="genre"] [class*="book"]`,
    category: `${common},[class*="category"] [class*="book"]`,
    'library-list': `${common},ul.lib-books > li`,
  };
  const pages = new Map();
  const linkIds = new WeakMap();

  function linkId(link) {
    if (!linkIds.has(link)) {
      const path = /^(?:(?:https?:)?\/\/[^/]+)?\/(book|comic)\/([^/?#]+)/i.exec(link.getAttribute('href'));
      const id = path?.[1].toLowerCase() === 'comic' ? /_(\d+)$/.exec(path[2])?.[1]
        : globalThis.WebnovelBookState.canonicalBookId(path?.[2]);
      linkIds.set(link, id);
    }
    return linkIds.get(link);
  }

  function singleBookId(element) {
    let id = null;
    for (const link of element.querySelectorAll(TITLE_LINK)) {
      const next = linkId(link);
      if (!next) continue;
      if (id && id !== next) return null;
      id = next;
    }
    return id;
  }

  function watchCards(page, listener) {
    let index = pages.get(page);
    if (!index) {
      const selector = selectors[page];
      const cardRows = new WeakMap();
      const linkRows = new WeakMap();
      const listeners = new Set();
      index = { rows: new Set(), listeners };
      pages.set(page, index);

      function rowFor(card, id, link) {
        if (!card) return null;
        const cached = cardRows.get(card);
        if (cached?.id === id) return cached;
        if (singleBookId(card) !== id) return null;
        const item = card.closest('li');
        const shell = item && (item === card || singleBookId(item) === id) ? item : card;
        let row = cardRows.get(shell);
        if (row?.id !== id) {
          row = { card: shell, id, comic: link.matches(COMIC_LINK) };
          cardRows.set(shell, row);
        }
        if (card !== shell) cardRows.set(card, row);
        return row;
      }

      function scan() {
        const rows = new Set();
        for (const link of document.querySelectorAll(TITLE_LINK)) {
          if (link.closest(NON_RESULTS)) continue;
          let row = linkRows.get(link);
          if (!row) {
            const id = linkId(link);
            if (!id) continue;
            row = rowFor(link.closest(selector), id, link) || rowFor(link.closest('article, li, section, .book-card'), id, link);
            if (!row) continue;
            linkRows.set(link, row);
          }
          rows.add(row);
        }
        const previous = index.rows;
        let changed = previous.size !== rows.size;
        const added = [];
        const removed = [];
        const oldOrder = previous.values();
        for (const row of rows) {
          if (!previous.has(row)) added.push(row);
          if (oldOrder.next().value !== row) changed = true;
        }
        if (!changed) return;
        for (const row of previous) if (!rows.has(row)) removed.push(row);
        index.rows = rows;
        for (const callback of listeners) callback(rows, added, removed);
      }

      index.stop = globalThis.WebnovelExtensionOnDomChange(scan);
      scan();
    }
    index.listeners.add(listener);
    listener(index.rows, index.rows, []);
    return () => {
      index.listeners.delete(listener);
      if (index.listeners.size) return;
      index.stop();
      pages.delete(page);
    };
  }

  function coverLink(card) {
    for (const link of card.querySelectorAll(TITLE_LINK)) {
      if (link.matches('.g_thumb') || link.querySelector('img')) return link;
    }
  }

  function authorLink(root) {
    return root.querySelector('address a[href*="/profile/"], [class*="author"] a[href*="/profile/"], a[href*="/profile/"]');
  }

  function detailHeading() {
    return document.querySelector('.det-info h1') || document.querySelector(DETAIL_HEADING);
  }

  function detailRow() {
    let row = document.querySelector('.ss-book-actions');
    if (row) return row;
    row = document.createElement('div');
    row.className = 'ss-book-actions';
    const heading = detailHeading();
    // The native title wrapper is a flex row; inserting inside it would squeeze the heading.
    const titleLine = heading?.parentElement.classList.contains('df') ? heading.parentElement : heading;
    if (titleLine) titleLine.parentElement.insertBefore(row, titleLine.nextElementSibling);
    else document.body.prepend(row);
    return row;
  }

  globalThis.WebnovelExtensionPageLayouts = { TITLE_LINK, watchCards, linkId, detailHeading, detailRow, authorLink, coverLink };
})();
