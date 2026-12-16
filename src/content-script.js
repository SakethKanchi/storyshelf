(() => {
  'use strict';

  function isChallenge() {
    return location.pathname?.startsWith('/cdn-cgi/challenge-platform/')
      || /^just a moment(?:\.{3}|…)?$/i.test(document.title?.trim() || '')
      || !!document.querySelector?.('#challenge-form,#challenge-stage,.cf-turnstile,iframe[src^="https://challenges.cloudflare.com/"]');
  }

  if (globalThis.__WEBNOVEL_TAGFILTER_EXTENSION_BOOTED__ || isChallenge()) return;
  globalThis.__WEBNOVEL_TAGFILTER_EXTENSION_BOOTED__ = true;

  const BOOK_LINK = 'a[href*="/book/"],a[href*="/comic/"]';
  const WATCHED_MARKUP = `${BOOK_LINK},.j_add_to_library,a.g_bt_add_lib`;
  const OWN_NODE = '[class*="webnovel-extension"],[class^="ss-"],[class*=" ss-"],[id^="storyshelf"],[id^="webnovel-extension"]';
  const domListeners = new Set();
  let domObserver = null;
  let domScheduled = false;
  let domReady = false;

  function relevantNode(node) {
    return node.nodeType === 1
      && !node.matches(OWN_NODE)
      && (node.matches(WATCHED_MARKUP) || node.querySelector(WATCHED_MARKUP) !== null);
  }

  function relevantMutation(record) {
    for (const node of record.addedNodes) if (relevantNode(node)) return true;
    for (const node of record.removedNodes) if (relevantNode(node)) return true;
    return false;
  }

  // StoryShelf's own nodes never wake the shared watcher.
  function watchDom() {
    if (!domReady || domObserver || !document.body || !domListeners.size) return;
    domObserver = new MutationObserver((records) => {
      if (domScheduled || !records.some(relevantMutation)) return;
      domScheduled = true;
      requestAnimationFrame(() => {
        domScheduled = false;
        domListeners.forEach((callback) => {
          try {
            callback();
          } catch {}
        });
      });
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
  }

  globalThis.WebnovelExtensionOnDomChange = (listener) => {
    domListeners.add(listener);
    watchDom();
    return () => {
      domListeners.delete(listener);
      if (domListeners.size || !domObserver) return;
      domObserver.disconnect();
      domObserver = null;
    };
  };

  globalThis.WebnovelExtensionAddStyle = (id, css) => {
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    document.documentElement.appendChild(style);
  };

  let currentUrl;
  let route;
  let startFeatures;
  globalThis.WebnovelExtensionOnReady = (load) => { startFeatures = load; };

  const scheduleIdle =
    globalThis.requestIdleCallback ||
    ((callback) => globalThis.setTimeout(callback, 0));
  const storage = globalThis.WebnovelExtensionStorage;
  let settings;
  let runtime = null;
  let bootToken = 0;
  const runtimeListeners = new Set();
  globalThis.WebnovelExtensionOnRuntime = (listener) => {
    runtimeListeners.add(listener);
    if (runtime) listener(runtime);
    return () => runtimeListeners.delete(listener);
  };

  function publish(nextRuntime) {
    runtime = nextRuntime;
    const dataset = document.documentElement.dataset;
    if (!runtime) delete dataset.webnovelTagfilter;
    else if (dataset.webnovelTagfilter !== runtime.route.kind) dataset.webnovelTagfilter = runtime.route.kind;
    runtimeListeners.forEach((listener) => {
      try {
        listener(nextRuntime);
      } catch {}
    });
  }

  function boot(token) {
    if (token !== bootToken) return;
    publish(settings.enabled === false ? null : Object.freeze({ route, settings }));
  }

  function scheduleBoot() {
    const token = ++bootToken;
    if (route.kind === 'unsupported' || settings?.enabled === false) publish(null);
    else if (route.kind === 'list') scheduleIdle(() => boot(token), { timeout: 1200 });
    else queueMicrotask(() => boot(token));
  }

  function bootCurrentRoute() {
    if (location.href === currentUrl) return;
    currentUrl = location.href;
    route = globalThis.WebnovelExtensionRoute.classify(currentUrl);
    scheduleBoot();
  }

  function start() {
    // At document-start, challenge markup may not have been parsed yet.
    if (isChallenge()) {
      publish(null);
      document.getElementById('storyshelf-ui-kit')?.remove();
      document.getElementById('storyshelf-site-theme')?.remove();
      return;
    }

    currentUrl = location.href;
    route = globalThis.WebnovelExtensionRoute.classify(currentUrl);
    if (route.kind === 'unsupported') {
      publish(null);
      return;
    }

    domReady = true;
    startFeatures?.();
    startFeatures = null;
    watchDom();

    for (const method of ['pushState', 'replaceState']) {
      const original = history[method];
      history[method] = function (...args) {
        const result = original.apply(this, args);
        queueMicrotask(bootCurrentRoute);
        return result;
      };
    }
    addEventListener('popstate', bootCurrentRoute, { passive: true });
    storage.onChange('settings', (value) => {
      settings = { ...storage.DEFAULT_SETTINGS, ...value };
      scheduleBoot();
    });

    settings = storage.getSettingsSync();
    boot(++bootToken);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else queueMicrotask(start);
})();
