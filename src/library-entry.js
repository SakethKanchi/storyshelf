(() => {
  'use strict';

  const extensionApi = globalThis.browser || globalThis.chrome;
  if (!extensionApi || !extensionApi.runtime || typeof globalThis.WebnovelExtensionOnRuntime !== 'function') return;

  let active = false;
  let link = null;
  let observer = null;
  let scheduled = false;

  function libraryUrl() {
    return typeof extensionApi.runtime.getURL === 'function'
      ? extensionApi.runtime.getURL('src/library.html')
      : '#';
  }

  function openLibrary(event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (extensionApi.runtime && typeof extensionApi.runtime.sendMessage === 'function') {
      Promise.resolve(extensionApi.runtime.sendMessage({ type: 'open-library' })).catch(() => {
        globalThis.open(libraryUrl(), '_blank');
      });
      return;
    }
    if (typeof globalThis.open === 'function') globalThis.open(libraryUrl(), '_blank');
  }

  function mountPoint() {
    const candidates = [...document.querySelectorAll('h1, h2, [class*="library-title"], [class*="library-header"]')];
    const heading = candidates.find((element) => /library|shelf|books/i.test(element.textContent || ''));
    return heading && heading.parentElement ? heading.parentElement : document.body;
  }

  function injectStyle() {
    if (document.getElementById('webnovel-extension-library-entry-style')) return;
    const style = document.createElement('style');
    style.id = 'webnovel-extension-library-entry-style';
    style.textContent = `
      .webnovel-extension-library-entry {
        display: inline-flex !important;
        align-items: center;
        gap: 6px;
        margin: 8px 0 8px 12px;
        padding: 7px 12px;
        border: 1px solid currentColor;
        border-radius: 999px;
        color: inherit;
        background: transparent;
        font: inherit;
        line-height: 1.2;
        text-decoration: none;
        cursor: pointer;
      }
      .webnovel-extension-library-entry:hover { opacity: .8; }
    `;
    document.documentElement.appendChild(style);
  }

  function render() {
    if (!active || !document.body) return;
    const existing = document.querySelector('.webnovel-extension-library-entry');
    if (existing) {
      link = existing;
      return;
    }
    injectStyle();
    link = document.createElement('a');
    link.className = 'webnovel-extension-library-entry';
    link.href = libraryUrl();
    link.textContent = 'Open StoryShelf library';
    link.setAttribute('aria-label', 'Open StoryShelf library');
    link.addEventListener('click', openLibrary);
    mountPoint().appendChild(link);
  }

  function scheduleRender() {
    if (scheduled || !active) return;
    scheduled = true;
    (globalThis.requestIdleCallback || ((callback) => setTimeout(callback, 0)))(() => {
      scheduled = false;
      render();
    }, { timeout: 1000 });
  }

  function stop() {
    active = false;
    scheduled = false;
    if (observer) observer.disconnect();
    observer = null;
    if (link) link.remove();
    link = null;
    const style = document.getElementById('webnovel-extension-library-entry-style');
    if (style) style.remove();
  }

  function handleRuntime(runtime) {
    if (!runtime || runtime.route.kind !== 'library') {
      stop();
      return;
    }
    active = true;
    scheduleRender();
    if (!observer && document.body && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(scheduleRender);
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  globalThis.WebnovelExtensionOnRuntime(handleRuntime);
})();
