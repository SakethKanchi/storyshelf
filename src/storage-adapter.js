(() => {
  'use strict';

  // Userscript managers inject GM_* as wrapper-scope bindings, not globalThis properties.
  const gmGet = typeof GM_getValue === 'function' ? GM_getValue : null;
  const gmSet = typeof GM_setValue === 'function' ? GM_setValue : null;
  const gmListen = typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : null;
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
    readerWidth: 0,
    readerFontSize: 0,
    readerLineHeight: 0,
    readerTextColor: '',
    readerBackground: '',
    readerFont: null,
    readerJustify: false,
    readerHideComments: false,
    theme: 'dark',
    wideLayout: false,
    cleanup: true,
    cardGrid: true,
    browseColumns: 0,
    libraryColumns: 0,
    filterMode: 'hide',
    blockedAuthors: [],
  });

  async function get(key) {
    if (!gmGet) return undefined;
    try {
      return await gmGet(key);
    } catch {
      return undefined;
    }
  }

  async function set(key, value) {
    if (!gmSet) return false;
    try {
      await gmSet(key, value);
      return true;
    } catch {
      return false;
    }
  }

  // Fires for saves from this tab and from other tabs.
  function onChange(key, listener) {
    gmListen?.(key, (_name, _oldValue, newValue) => listener(newValue));
  }

  async function getBooks() {
    const { books, dirty } = bookState.normalizeBooks(await get(BOOKS_KEY));
    if (dirty) await set(BOOKS_KEY, books);
    return books;
  }

  function setBooks(books) {
    return set(BOOKS_KEY, bookState.normalizeBooks(books).books);
  }

  async function updateBook(rawId, update) {
    const id = bookState.canonicalBookId(rawId);
    if (!id) return null;
    const books = await getBooks();
    const current = books[id] || bookState.normalizeBook();
    const next = typeof update === 'function' ? update(current) : { ...current, ...update };
    if (!next || !bookState.isWanted(next)) delete books[id];
    else books[id] = bookState.normalizeBook(next);
    await set(BOOKS_KEY, books);
    return books[id] || null;
  }

  function mergeSettings(settings) {
    return settings && typeof settings === 'object'
      ? { ...DEFAULT_SETTINGS, ...settings }
      : { ...DEFAULT_SETTINGS };
  }

  function getSettingsSync() {
    try {
      return mergeSettings(gmGet?.(SETTINGS_KEY));
    } catch {
      return mergeSettings();
    }
  }

  async function getSettings() {
    return mergeSettings(await get(SETTINGS_KEY));
  }

  async function request(url, { accept } = {}) {
    const page = typeof unsafeWindow === 'undefined' ? null : unsafeWindow;
    let options = { method: 'GET', credentials: 'include' };
    if (accept) options.headers = { Accept: accept };
    // Firefox page scripts cannot read objects created in a privileged compartment.
    if (page && typeof cloneInto === 'function') options = cloneInto(options, page);
    // Firefox: page promises may only call back into the sandbox through exported functions.
    const settle = (promise) => page && typeof exportFunction === 'function'
      ? new Promise((resolve, reject) => promise.then(exportFunction(resolve, page), exportFunction(reject, page)))
      : promise;
    // No AbortSignal: a sandbox signal handed to the page's fetch throws in Firefox.
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Request timed out')), 10000); });
    try {
      if (!page) return await Promise.race([fetch(url, options), timeout]);
      // Called through Xrays, the page fetch rejects relative URLs.
      const response = await Promise.race([settle(page.fetch(new URL(url, location.href).href, options)), timeout]);
      return { ok: response.ok, status: response.status, url: response.url, text: () => settle(response.text()), json: () => settle(response.json()) };
    } finally {
      clearTimeout(timer);
    }
  }

  let pendingSettingsWrite = Promise.resolve();
  function updateSettings(patch) {
    // Desk, Reader, and the browse bar can save while another write is pending.
    pendingSettingsWrite = pendingSettingsWrite.then(async () => {
      const settings = { ...(await getSettings()), ...patch };
      return (await set(SETTINGS_KEY, settings)) && settings;
    });
    return pendingSettingsWrite;
  }

  globalThis.WebnovelExtensionStorage = Object.freeze({
    get,
    set,
    onChange,
    getBooks,
    setBooks,
    updateBook,
    getSettings,
    getSettingsSync,
    updateSettings,
    request,
    DEFAULT_SETTINGS,
  });
})();
