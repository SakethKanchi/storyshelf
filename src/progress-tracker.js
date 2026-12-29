(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const { TITLE_LINK, linkId, watchCards, detailRow, coverLink } = globalThis.WebnovelExtensionPageLayouts;
  const STYLE_ID = 'storyshelf-progress-tracker';
  const badges = new Map();
  let books = {};
  let rows = [];
  let page, unwatch, detailId, bookPage, chapterKey, chapterSegment, badge;
  let lastTrackedKey = '';
  let bookRequest = 0;

  function parseChapter(text = '') {
    const match = /chapter[\s_#.-]*(\d+)|\bch\.?\s*(\d+)\b|^\s*(\d+)\s*[-–:.]/i.exec(text || '');
    return match ? Number(match[1] ?? match[2] ?? match[3]) : null;
  }

  function pageTitle(id) {
    for (const link of document.querySelectorAll(TITLE_LINK)) {
      if (linkId(link) !== id || link.querySelector('img')) continue;
      const title = state.cleanBookTitle(link.textContent);
      if (title.length > 1) return title;
    }
    const title = state.cleanBookTitle(document.querySelector('[class*="book-name"], [class*="book-title"]')?.textContent);
    return parseChapter(title) == null ? title : '';
  }

  function removeDetailProgress() {
    if (!badge) return;
    const row = badge.parentElement;
    badge.remove();
    if (row && !row.children.length) row.remove();
    badge = null;
  }

  function progressText(chapter, total) {
    return `${chapter}${total ? ` / ${total}` : ''}`;
  }

  function renderDetail(book) {
    if (!book && !bookPage) return removeDetailProgress();
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'ss-book-progress ss-badge ss-num';
      detailRow().prepend(badge);
    }
    const text = `Reading progress: chapter ${progressText(book?.chapter ?? 0, book?.totalChapters)}`;
    if (badge.textContent !== text) badge.textContent = text;
  }

  function renderCard(row) {
    let element = badges.get(row);
    const book = books[row.id];
    if (book?.chapter == null) {
      if (element) {
        element.remove();
        badges.delete(row);
      }
      return;
    }
    if (!element) {
      element = document.createElement('span');
      element.className = 'ss-card-progress ss-badge ss-badge--accent ss-num';
      const link = coverLink(row.card);
      const cover = link?.querySelector('.g_thumb') || link;
      (cover || row.card).appendChild(element);
      badges.set(row, element);
    }
    const label = `Chapter ${progressText(book.chapter, book.totalChapters)}`;
    // Ranking thumbnails are about 50px wide, so they show the bare chapter number.
    const text = row.card.closest('.j_rank_wrapper') ? String(book.chapter) : label;
    if (element.textContent !== text) element.textContent = text;
    if (element.title !== label) element.title = label;
  }

  function renderCards(nextRows, added, removed) {
    rows = nextRows;
    for (const row of removed) {
      badges.get(row)?.remove();
      badges.delete(row);
    }
    for (const row of added) renderCard(row);
  }

  async function track(id, book) {
    if (!chapterKey || lastTrackedKey === chapterKey || !book) return;
    lastTrackedKey = chapterKey;
    const chapter = parseChapter(document.querySelector('h1,.cha-tit,[class*="chapter-title"]')?.textContent)
      ?? parseChapter(chapterSegment) ?? parseChapter(document.querySelector('[class*="crumb"],nav')?.textContent);
    const title = book.title ? '' : pageTitle(id);
    let cover = null;
    if (!book.cover) {
      for (const image of document.querySelectorAll('img[src]')) {
        if (/book|cover|novel/i.test(image.src)) { cover = image.src; break; }
      }
    }
    const text = document.body.textContent;
    const count = (/(?:total\s+chapters?|chapter\s+count)\s*[:#]?\s*([\d,]+)/i.exec(text)
      || /\b([\d,]+)\s+chapters?\b/i.exec(text))?.[1];
    const total = count ? Number(count.replace(/,/g, '')) : null;
    await storage.updateBook(id, (current) => {
      const next = { ...current, lastReadAt: Date.now() };
      if (chapter != null && (next.chapter == null || chapter > next.chapter)) next.chapter = chapter;
      if (total != null && (next.totalChapters == null || total > next.totalChapters)) next.totalChapters = total;
      if (next.totalChapters > 0) {
        next.freshChapters = Math.min(next.freshChapters, Math.max(0, next.totalChapters - (next.chapter ?? 0)));
      }
      if (title && !next.title) next.title = title;
      if (cover && !next.cover) next.cover = cover;
      return next;
    });
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
  }

  async function reloadBooks() {
    const token = ++bookRequest;
    const next = await storage.getBooks();
    if (token !== bookRequest) return;
    const previous = books;
    books = next;
    if (detailId) {
      renderDetail(books[detailId]);
      track(detailId, books[detailId]);
    }
    for (const row of rows) {
      if (previous[row.id]?.chapter !== books[row.id]?.chapter
        || previous[row.id]?.totalChapters !== books[row.id]?.totalChapters) renderCard(row);
    }
  }

  document.addEventListener('webnovel-extension-books-changed', () => {
    if (unwatch || detailId) reloadBooks();
  });

  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    const route = runtime?.route;
    const nextPage = route?.kind === 'list' ? route.page : null;
    const id = ['book', 'chapter'].includes(route?.kind) ? state.canonicalBookId(route.rawBookId) : null;
    const key = route?.kind === 'chapter' ? location.pathname + location.search : '';
    if (nextPage === page && id === detailId && key === chapterKey && (!badge || badge.isConnected)) return;
    if (page !== nextPage && unwatch) {
      unwatch();
      unwatch = null;
      for (const element of badges.values()) element.remove();
      badges.clear();
      rows = [];
    }
    if (id !== detailId || (badge && !badge.isConnected)) removeDetailProgress();
    page = nextPage;
    detailId = id;
    bookPage = route?.kind === 'book';
    chapterKey = key;
    if (!key) lastTrackedKey = '';
    chapterSegment = route?.chapterSegment;
    if (!page && !id) {
      books = {};
      bookRequest++;
      document.getElementById(STYLE_ID)?.remove();
      return;
    }
    globalThis.WebnovelExtensionAddStyle(STYLE_ID, `
      .ss-book-progress { height:32px; padding-inline:12px; font-size:12px; }
      :where(a,.g_thumb):has(> .ss-card-progress):not(.pa) { position:relative; }
      :is(a,.g_thumb) > .ss-card-progress { position:absolute; z-index:1; inset-inline:4px auto; inset-block-end:4px;
        max-width:calc(100% - 8px); box-sizing:border-box; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; line-height:20px; }
    `);
    if (page && !unwatch) unwatch = watchCards(page, renderCards);
    reloadBooks();
  });
})();
