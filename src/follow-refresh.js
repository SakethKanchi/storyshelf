(() => {
  'use strict';

  const { cleanBookTitle } = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const FETCH_LIMIT = 4;
  const waiters = [];
  const inFlight = new Map();
  let activeFetches = 0;
  let running;

  function statusText(text) {
    for (const element of document.querySelectorAll('[data-follow-status]')) {
      if (element.textContent !== text) element.textContent = text;
    }
  }

  function usableTitle(id, title) {
    if (!title || title.toLowerCase() === id.toLowerCase() || title.length > 160
      || !/[\p{L}\p{N}]/u.test(title) || /^\d{5,}$|[\uFFFD{}]/.test(title)
      || /^(?:undefined|null|nan|\[object Object\])$/i.test(title) || /(?:Ã.|Â.|â.|ð.){2,}/u.test(title)
      || /^[A-Za-z0-9+/_=-]{24,}$/.test(title)) return false;
    if (title.startsWith('[') && title.endsWith(']')) {
      try { JSON.parse(title); return false; } catch {}
    }
    return true;
  }

  function parseTotalChapters(html, id) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const book = `(?:bookId|book_id)["']?\\s*[:=]\\s*["']?${escaped}(?![\\w-])["']?`;
    const total = 'totalChapterNum["\']?\\s*[:=]\\s*["\']?(\\d[\\d,]*)';
    const match = html.match(new RegExp(`${book}[\\s\\S]{0,700}?${total}`, 'i'))
      || html.match(new RegExp(`${total}[\\s\\S]{0,700}?${book}`, 'i'))
      || html.match(new RegExp(total, 'i'))
      || html.match(/(?:total\s+chapters?|chapter\s+count)\s*[:#]?\s*([\d,]+)/i)
      || html.match(/\b([\d,]+)\s+chapters?\b/i);
    return globalThis.WebnovelExtensionLibrarySync.chapterNumber(match?.[1]) || null;
  }

  function openGraph(html, property) {
    const tag = html.match(new RegExp(`<meta\\b[^>]*\\bproperty\\s*=\\s*["']og:${property}["'][^>]*>`, 'i'))?.[0];
    const content = tag?.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    return content?.[1] ?? content?.[2];
  }

  function fetchBookMeta(id, comicPath) {
    const path = comicPath || `/book/${encodeURIComponent(id)}`;
    if (!inFlight.has(path)) inFlight.set(path, requestBookMeta(id, path).finally(() => inFlight.delete(path)));
    return inFlight.get(path);
  }

  async function requestBookMeta(id, path) {
    if (activeFetches === FETCH_LIMIT) await new Promise((resolve) => waiters.push(resolve));
    else activeFetches++;
    try {
      const response = await storage.request(path, { accept: 'text/html' });
      if (!response.ok || /passport\.webnovel\.com|\/login(?:[./?#]|$)/i.test(response.url || '')) return null;
      const html = await response.text();
      const pageTitle = html.match(/<title\b[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || '';
      if (/^just a moment[.!…]*$|^(?:sign\s*in|log\s*in)(?:\s*[-–|]\s*WebNovel)?$/i.test(pageTitle)) return null;
      const ogTitle = cleanBookTitle(openGraph(html, 'title'));
      const title = usableTitle(id, ogTitle) ? ogTitle
        : cleanBookTitle(pageTitle.replace(/\s[-–|]\s[^-–|]+\s[-–|]\sWebNovel\s*$/i, ''));
      const cover = openGraph(html, 'image') || html.match(/(?:https?:)?\/\/book-pic\.webnovel\.com\/[^"'\s<>]+/i)?.[0];
      return {
        title: usableTitle(id, title) ? title : null,
        author: cleanBookTitle(openGraph(html, 'author')) || null,
        totalChapters: parseTotalChapters(html, id),
        cover: cover?.replace(/&amp;/gi, '&') || null,
      };
    } catch {
      return null;
    } finally {
      const next = waiters.shift();
      if (next) next();
      else activeFetches--;
    }
  }

  function check() {
    running ??= checkFollowed().finally(() => { running = null; });
    return running;
  }

  async function checkFollowed() {
    const books = await storage.getBooks();
    const ids = Object.keys(books).filter((id) => books[id].followed);
    let found = 0, failed = 0;
    if (!ids.length) {
      statusText('Follow a book to check for new chapters.');
      return { checked: 0, found: 0 };
    }
    const metadata = ids.map((id) => fetchBookMeta(id, books[id].comicPath));
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      statusText(`Checking ${i + 1} of ${ids.length}…`);
      const meta = await metadata[i];
      const live = meta?.totalChapters;
      if (!live) { failed++; continue; }
      await storage.updateBook(id, (book) => {
        if (!book.followed) return book;
        const previous = book.totalChapters > 0 ? book.totalChapters : null;
        let freshChapters = book.freshChapters;
        if (previous != null && live > previous) {
          freshChapters += live - previous;
          found++;
        } else if (previous == null && book.chapter != null && live > book.chapter) {
          freshChapters = Math.max(freshChapters, live - book.chapter);
          found++;
        }
        const now = Date.now();
        return { ...book, freshChapters, lastCheckedAt: now, updatedAt: now,
          title: usableTitle(id, book.title) ? book.title : meta.title || book.title,
          cover: meta.cover || book.cover, author: book.author || meta.author, totalChapters: live };
      });
    }
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
    const result = found ? `${found} book${found === 1 ? '' : 's'} with new chapters.` : failed === ids.length ? '' : 'No new chapters found.';
    statusText(failed ? `${result ? `${result} ` : ''}Could not check ${failed} book${failed === 1 ? '' : 's'}. Try again.` : result);
    return { checked: ids.length, found };
  }

  globalThis.WebnovelExtensionFollowRefresh = Object.freeze({ check, fetchBookMeta, usableTitle });
})();
