(() => {
  'use strict';

  const { canonicalBookId, cleanBookTitle, normalizeBook } = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const SYNC_INTERVAL = 60 * 60 * 1000;
  const LAST_SYNC = 'lastSyncAt';
  let running;
  let writes = Promise.resolve();

  function chapterNumber(value) {
    const digits = value?.match(/\d[\d,]*/)?.[0];
    if (!digits) return null;
    const number = Number(digits.replace(/,/g, ''));
    return Number.isFinite(number) ? number : null;
  }

  function readLibraryCard(card) {
    const body = card.querySelector('.m-book');
    const link = body?.querySelector(':scope > a.c_000:is([href^="/book/"],[href^="/comic/"])');
    const slug = link?.getAttribute('href').match(/^\/(?:book|comic)\/([^/?#]+)/i)?.[1];
    const id = canonicalBookId(slug);
    if (!id || !/^[a-z\d_-]+$/i.test(id) || id in Object.prototype) return null;

    const heading = cleanBookTitle(link.querySelector('h3')?.textContent || link.getAttribute('title'));
    const title = heading.toLowerCase() === id.toLowerCase() ? '' : heading;
    const image = link.querySelector('.g_thumb img');
    const source = image?.getAttribute('data-original') || image?.getAttribute('src');
    const cover = source?.startsWith('//') ? `https:${source}` : /^https:\/\//i.test(source) ? source : null;
    const progress = body.querySelector('strong');
    const pair = progress?.textContent.match(/(\d[\d,]*)\s*(?:\/|\bof\b)\s*(\d[\d,]*)/i)
      || card.textContent.match(/\bProgress\s*(\d[\d,]*)\s*\/\s*(\d[\d,]*)/i);
    const chapter = chapterNumber(pair?.[1]);
    const totalChapters = chapterNumber(pair?.[2]);
    return { body, link, progress, id, title, cover, chapter, totalChapters, hasUpdate: card.classList.contains('_update') };
  }

  function upsert(entries, complete = false) {
    writes = writes.then(async () => {
      const books = await storage.getBooks();
      const now = Date.now();
      let changed = 0;
      for (const [id, entry] of entries) {
        const book = books[id] || normalizeBook();
        const title = entry.title || book.title;
        const cover = entry.cover ?? book.cover;
        const chapter = entry.chapter ?? book.chapter;
        const totalChapters = entry.totalChapters ?? book.totalChapters;
        const left = totalChapters > 0 ? Math.max(0, totalChapters - (chapter ?? 0)) : null;
        // WebNovel only flags that a book has an update, so the count is the chapters left to read.
        const freshChapters = entry.hasUpdate ? left ?? Math.max(1, book.freshChapters)
          : book.followed ? Math.min(book.freshChapters, left ?? Infinity) : 0;
        if (book.inLibrary && title === book.title && cover === book.cover && chapter === book.chapter
          && totalChapters === book.totalChapters && freshChapters === book.freshChapters) continue;
        const lastReadAt = chapter > 0 && chapter !== book.chapter ? now : book.lastReadAt;
        books[id] = { ...book, title, cover, chapter, totalChapters, freshChapters, lastReadAt, inLibrary: true, updatedAt: now };
        changed++;
      }
      if (complete) {
        for (const [id, book] of Object.entries(books)) {
          if (!book.inLibrary || entries.has(id)) continue;
          book.inLibrary = false;
          changed++;
        }
      }
      if (!changed) return 0;
      if (!await storage.setBooks(books)) return null;
      document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
      return changed;
    });
    return writes;
  }

  async function syncLibrary() {
    await storage.set(LAST_SYNC, Date.now());
    let list;
    try {
      const response = await storage.request('/library', { accept: 'text/html' });
      if (!response.ok || /passport\.webnovel\.com|\/login(?:[./?#]|$)/i.test(response.url || '')) return null;
      const html = await response.text();
      list = new DOMParser().parseFromString(html, 'text/html').querySelector('ul.g_row.lib-books');
    } catch (error) {
      console.warn(`StoryShelf: could not import the WebNovel library: ${error?.message || error}`);
      return null;
    }
    if (!list) return null;
    const entries = new Map();
    let skipped = false;
    for (const card of list.children) {
      if (!card.matches('li.g_col')) continue;
      const entry = readLibraryCard(card);
      if (entry) entries.set(entry.id, entry);
      else skipped = true;
    }
    // Only a fully parsed list may mark missing books as removed from the WebNovel library.
    return upsert(entries, !skipped);
  }

  function sync() {
    running ??= syncLibrary().finally(() => { running = null; });
    return running;
  }

  globalThis.WebnovelExtensionOnRuntime?.(async (runtime) => {
    if (runtime && Date.now() - (await storage.get(LAST_SYNC) || 0) >= SYNC_INTERVAL) sync();
  });

  globalThis.WebnovelExtensionLibrarySync = Object.freeze({ chapterNumber, readLibraryCard, upsert, sync });
})();
