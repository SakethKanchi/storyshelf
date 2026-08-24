(() => {
  'use strict';

  const state = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  if (!state || !storage || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  let active = false;
  let observer = null;
  let scheduled = false;
  const librarySync = globalThis.WebnovelExtensionLibrarySync;

  function parseProgress() {
    return librarySync && typeof librarySync.parseLibraryProgress === 'function'
      ? librarySync.parseLibraryProgress(document)
      : {};
  }

  async function scan() {
    scheduled = false;
    if (!active) return;
    const books = await storage.getBooks();
    const nextBooks = { ...books };
    const now = Date.now();
    let changed = false;
    for (const [id, chapter] of Object.entries(parseProgress())) {
      if (!books[id] || books[id].chapter === chapter) continue;
      nextBooks[id] = { ...books[id], chapter, lastReadAt: now };
      changed = true;
    }
    if (!changed) return;
    if (typeof storage.setBooks === 'function') {
      await storage.setBooks(nextBooks);
    } else if (typeof storage.updateBook === 'function') {
      for (const [id, book] of Object.entries(nextBooks)) {
        if (book === books[id]) continue;
        await storage.updateBook(id, book);
      }
    }
    document.dispatchEvent(new CustomEvent('webnovel-extension-books-changed'));
  }

  function scheduleScan() {
    if (scheduled || !active) return;
    scheduled = true;
    (globalThis.requestIdleCallback || ((callback) => setTimeout(callback, 0)))(scan, { timeout: 1000 });
  }

  function stop() {
    active = false;
    scheduled = false;
    if (observer) observer.disconnect();
    observer = null;
  }

  function handleRuntime(runtime) {
    if (!runtime || runtime.route.kind !== 'library') {
      stop();
      return;
    }
    active = true;
    scheduleScan();
    if (!observer && typeof MutationObserver !== 'undefined' && document.body) {
      observer = new MutationObserver(scheduleScan);
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
