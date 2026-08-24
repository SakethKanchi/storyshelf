(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  if (!state || !storage || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  let active = false;
  let running = false;

  function statusText(text) {
    const element = document.querySelector('[data-follow-status]');
    if (element) element.textContent = text;
  }

  function parseTotalChapters(html, id) {
    const value = String(html || '');
    const escaped = String(id || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nearby = id && value.match(new RegExp(`(?:bookId|book_id)"?\\s*[:=]\\s*"?${escaped}"?[\\s\\S]{0,700}?totalChapterNum"?\\s*[:=]\\s*"?(\\d+)`, 'i'));
    if (nearby) return Number(nearby[1]);
    const reverse = id && value.match(new RegExp(`totalChapterNum"?\\s*[:=]\\s*"?(\\d+)[\\s\\S]{0,700}?(?:bookId|book_id)"?\\s*[:=]\\s*"?${escaped}`, 'i'));
    if (reverse) return Number(reverse[1]);
    const generic = value.match(/totalChapterNum"?\s*[:=]\s*"?(\d+)/i);
    if (generic) return Number(generic[1]);
    const text =
      value.match(/(?:total\s+chapters?|chapter\s+count)\s*[:#]?\s*([\d,]+)/i) ||
      value.match(/\b([\d,]+)\s+chapters?\b/i);
    return text ? Number(text[1].replace(/,/g, '')) : null;
  }

  function parseCover(html, id) {
    const value = String(html || '');
    const escaped = String(id || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nearby = id && value.match(new RegExp(`(?:bookId|book_id)"?\\s*[:=]\\s*"?${escaped}"?[\\s\\S]{0,700}?(?:bookcover|cover)[^"']*["']\\s*[:=]\\s*["']([^"']+)`, 'i'));
    const generic = value.match(/(?:https?:)?\/\/book-pic\.webnovel\.com\/[^"'\s<>]+/i);
    return nearby ? nearby[1] : generic ? generic[0].replace(/\\\//g, '/') : null;
  }

  function parseTitle(html) {
    const value = String(html || '');
    const match =
      value.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) ||
      value.match(/<title[^>]*>([^<]+)/i);
    if (!match) return null;
    const raw = match[1]
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>');
    const title = state && typeof state.cleanBookTitle === 'function' ? state.cleanBookTitle(raw) : raw.trim();
    return title || null;
  }

  async function fetchBookMeta(id) {
    try {
      const response = await fetch(`https://www.webnovel.com/book/${encodeURIComponent(id)}`, {
        credentials: 'include',
        headers: { Accept: 'text/html', 'Cache-Control': 'no-cache' },
      });
      if (!response.ok) return null;
      const html = await response.text();
      if (/just a moment|cf-browser-verification|sign in/i.test(html.slice(0, 2500))) return null;
      return {
        title: parseTitle(html),
        totalChapters: parseTotalChapters(html, id),
        cover: parseCover(html, id),
      };
    } catch {
      return null;
    }
  }

  async function check() {
    if (!active || running) return { checked: 0, found: 0 };
    running = true;
    const books = await storage.getBooks();
    const followed = Object.entries(books).filter(([, book]) => book.followed);
    let found = 0;
    let checked = 0;
    statusText(followed.length ? `Checking 0/${followed.length}…` : 'Nothing followed yet.');
    for (const [id, book] of followed) {
      checked += 1;
      statusText(`Checking ${checked}/${followed.length}…`);
      const meta = await fetchBookMeta(id);
      if (meta) {
        const live = meta.totalChapters;
        if (meta.title && (!book.title || book.title === id || /[\uFFFD{}[\]]/.test(book.title))) book.title = meta.title;
        if (meta.cover && meta.cover !== book.cover) book.cover = meta.cover;
        if (live != null) {
          const previous = book.totalChapters;
          if (previous != null && live > previous) {
            book.freshChapters = (book.freshChapters || 0) + live - previous;
            found += 1;
          } else if (previous == null && book.chapter != null && live > book.chapter) {
            book.freshChapters = Math.max(book.freshChapters || 0, live - book.chapter);
            if (live > book.chapter) found += 1;
          }
          book.totalChapters = live;
        }
        book.lastCheckedAt = Date.now();
        book.updatedAt = Date.now();
      }
      if (checked < followed.length) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (followed.length) await storage.setBooks(books);
    running = false;
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
    const summary = found ? `Done — ${found} book${found === 1 ? '' : 's'} with new chapters.` : `Done — no new chapters (${checked} checked).`;
    setTimeout(() => statusText(summary), 0);
    return { checked, found };
  }

  function handleRuntime(runtime) {
    active = !!runtime && runtime.route.kind === 'library';
    if (!active) running = false;
  }

  globalThis.WebnovelExtensionFollowRefresh = Object.freeze({ check, fetchBookMeta });
  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
