(() => {
  'use strict';

  const extensionApi = globalThis.browser || globalThis.chrome;
  const storage = extensionApi && extensionApi.storage && extensionApi.storage.local;
  const bookState = globalThis.WebnovelBookState;
  const BOOKS_KEY = 'books';
  const SETTINGS_KEY = 'settings';
  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    filtersEnabled: true,
    excludedTags: [],
    includedTags: [],
    minRating: 0,
    minChapters: 0,
    minStones: 0,
    showUnrated: true,
    showBlocked: false,
    hideLibraryBooks: false,
    sortMode: '',
  });

  async function get(key) {
    if (!storage || typeof storage.get !== 'function') return undefined;
    try {
      const values = await storage.get(key);
      return values ? values[key] : undefined;
    } catch {
      return undefined;
    }
  }

  async function set(key, value) {
    if (!storage || typeof storage.set !== 'function') return false;
    try {
      await storage.set({ [key]: value });
      return true;
    } catch {
      return false;
    }
  }

  function readLegacyBooks() {
    try {
      for (const key of ['tf:books', 'tfBooks']) {
        const raw = localStorage.getItem(key);
        if (raw == null) continue;
        try {
          return JSON.parse(raw);
        } catch {
          return undefined;
        }
      }
    } catch {}
    return undefined;
  }

  async function getBooks() {
    if (!bookState) return {};
    let raw = await get(BOOKS_KEY);
    if (raw === undefined) raw = readLegacyBooks();
    const normalized = bookState.normalizeBooks(raw);
    if (normalized.dirty || raw === undefined) await set(BOOKS_KEY, normalized.books);
    return normalized.books;
  }

  async function setBooks(books) {
    if (!bookState) return false;
    const normalized = bookState.normalizeBooks(books).books;
    return set(BOOKS_KEY, normalized);
  }

  async function updateBook(rawId, update) {
    if (!bookState) return null;
    const id = bookState.canonicalBookId(rawId);
    if (!id) return null;
    const books = await getBooks();
    const current = books[id] || bookState.normalizeBook();
    const next = typeof update === 'function' ? update(current) : { ...current, ...update };
    if (!next || !bookState.isWanted(next)) delete books[id];
    else books[id] = bookState.normalizeBook(next);
    await setBooks(books);
    return books[id] || null;
  }

  async function getSettings() {
    const settings = await get(SETTINGS_KEY);
    return settings && typeof settings === 'object'
      ? { ...DEFAULT_SETTINGS, ...settings }
      : { ...DEFAULT_SETTINGS };
  }

  globalThis.WebnovelExtensionStorage = Object.freeze({
    get,
    set,
    getBooks,
    setBooks,
    updateBook,
    getSettings,
    DEFAULT_SETTINGS,
  });
})();
