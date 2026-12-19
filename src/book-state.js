(() => {
  'use strict';

  const BOARD_COL_IDS = new Set(['queue', 'reading', 'hold', 'done']);
  const MARKS = new Set(['like', 'dislike', 'block']);

  function canonicalBookId(raw) {
    if (raw == null) return null;
    let id = String(raw).trim();
    if (/^[a-z\d-]+$/i.test(id)) return id;
    if (id.includes('%')) {
      try { id = decodeURIComponent(id); } catch {}
    }
    id = id.replace(/^\/+/, '');
    if (/^book\//i.test(id)) id = id.slice(5);
    const end = id.search(/[/?#]/);
    if (end !== -1) id = id.slice(0, end);
    return /_(\d{5,})$/.exec(id)?.[1] || id || null;
  }

  const ENTITIES = { quot: '"', '#39': "'", lt: '<', gt: '>' };
  const TITLE_CHROME = /[\u{1F44D}\u{1F44E}\u{1F6AB}\u{1F4DA}\u{1F4D6}\u2728\u2B50\u2605\u2606\u2665\u2661\u00B7\u2022]|:(?:thumbsup|thumbsdown|no_entry_sign|book):/giu;
  const fromCodePoint = (source, code) => code <= 0x10FFFF ? String.fromCodePoint(code) : source;

  function cleanBookTitle(value) {
    if (typeof value !== 'string' || !value) return '';
    let title = value.replace(/[\u0000-\u001F\u007F\uFFFD]/g, ' ');
    if (title.includes('&')) {
      title = title.replace(/&amp;/gi, '&')
        .replace(/&(quot|#39|lt|gt);/gi, (_, entity) => ENTITIES[entity.toLowerCase()])
        .replace(/&#x([0-9a-f]+);/gi, (source, hex) => fromCodePoint(source, parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (source, decimal) => fromCodePoint(source, Number(decimal)));
    }
    return title.replace(TITLE_CHROME, ' ').replace(/\s{2,}|[^\S ]/g, ' ')
      .replace(/\s*[-–|]\s*Webnovel.*$/i, '').trim();
  }

  function finiteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function normalizeBook(raw = {}) {
    const value = raw && typeof raw === 'object' ? raw : {};
    const boardOrder = finiteNumber(value.boardOrder);
    let sortOrder = finiteNumber(value.sortOrder);
    if (sortOrder == null) sortOrder = boardOrder;
    const author = typeof value.author === 'string' && value.author.trim();
    const comicPath = typeof value.comicPath === 'string' && /^\/comic\/(?:[^/?#\\\s]+_)?\d+\/?$/.test(value.comicPath) && value.comicPath;
    return {
      mark: MARKS.has(value.mark) ? value.mark : null,
      title: cleanBookTitle(value.title),
      ...(author ? { author } : {}),
      ...(comicPath ? { comicPath } : {}),
      cover: typeof value.cover === 'string' && value.cover ? value.cover : null,
      chapter: finiteNumber(value.chapter),
      totalChapters: finiteNumber(value.totalChapters),
      lastReadAt: finiteNumber(value.lastReadAt),
      boardCol: BOARD_COL_IDS.has(value.boardCol) ? value.boardCol : null,
      boardOrder,
      sortOrder,
      followed: value.followed === true,
      readLater: value.readLater === true,
      inLibrary: value.inLibrary === true,
      freshChapters: finiteNumber(value.freshChapters) > 0 ? value.freshChapters : 0,
      lastCheckedAt: finiteNumber(value.lastCheckedAt),
      updatedAt: finiteNumber(value.updatedAt) || Date.now(),
    };
  }

  function mergeBooks(a, b) {
    const left = normalizeBook(a);
    const right = normalizeBook(b);
    const merged = { ...left, ...right };
    merged.mark = right.updatedAt >= left.updatedAt ? right.mark || left.mark : left.mark || right.mark;
    merged.title = (right.title.length >= left.title.length ? right.title : left.title) || '';
    merged.cover = right.cover || left.cover || null;
    merged.author = right.author || left.author;
    merged.chapter = Math.max(left.chapter || 0, right.chapter || 0) || null;
    merged.totalChapters = Math.max(left.totalChapters || 0, right.totalChapters || 0) || null;
    merged.lastReadAt = Math.max(left.lastReadAt || 0, right.lastReadAt || 0) || null;
    merged.freshChapters = Math.max(left.freshChapters || 0, right.freshChapters || 0);
    merged.followed = left.followed || right.followed;
    merged.readLater = left.readLater || right.readLater;
    merged.inLibrary = left.inLibrary || right.inLibrary;
    merged.boardCol = right.boardCol || left.boardCol || null;
    merged.boardOrder = left.boardOrder == null ? right.boardOrder : right.boardOrder == null ? left.boardOrder : Math.min(left.boardOrder, right.boardOrder);
    merged.sortOrder = left.sortOrder == null ? right.sortOrder : right.sortOrder == null ? left.sortOrder : Math.min(left.sortOrder, right.sortOrder);
    merged.updatedAt = Math.max(left.updatedAt || 0, right.updatedAt || 0) || Date.now();
    return normalizeBook(merged);
  }

  function normalizeBooks(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { books: {}, dirty: raw !== undefined };
    const books = {};
    let dirty = false;
    Object.entries(raw).forEach(([rawId, value]) => {
      const id = canonicalBookId(rawId);
      if (!id) {
        dirty = true;
        return;
      }
      const normalized = typeof value === 'string' ? normalizeBook({ mark: value }) : normalizeBook(value);
      if (rawId !== id || JSON.stringify(value) !== JSON.stringify(normalized)) dirty = true;
      books[id] = books[id] ? mergeBooks(books[id], normalized) : normalized;
    });
    return { books, dirty };
  }

  function isWanted(book) {
    return !!(book && (book.mark || book.followed || book.readLater || book.inLibrary
      || book.chapter != null || book.lastReadAt != null));
  }

  function applyMark(rawBook, mark, now = Date.now()) {
    const book = normalizeBook(rawBook);
    const nextMark = MARKS.has(mark) && book.mark !== mark ? mark : null;
    book.mark = nextMark;
    if (nextMark && !book.boardCol) {
      book.boardCol = nextMark === 'like' ? 'queue' : nextMark === 'dislike' ? 'hold' : 'done';
    }
    if (nextMark && book.boardOrder == null) book.boardOrder = now;
    if (nextMark && book.sortOrder == null) book.sortOrder = now;
    book.updatedAt = now;
    return isWanted(book) ? book : null;
  }

  // One ribbon per book, by precedence: reading, following, liked, read later. Not for me and blocked get none.
  function ribbonKind(book) {
    if (!book || book.mark === 'dislike' || book.mark === 'block') return null;
    if (book.chapter != null) return 'reading';
    if (book.followed) return 'follow';
    if (book.mark === 'like') return 'like';
    return book.readLater ? 'later' : null;
  }

  globalThis.WebnovelBookState = Object.freeze({
    BOARD_COL_IDS: Object.freeze([...BOARD_COL_IDS]),
    ribbonKind,
    canonicalBookId,
    cleanBookTitle,
    normalizeBook,
    normalizeBooks,
    mergeBooks,
    isWanted,
    applyMark,
  });
})();
