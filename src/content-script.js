(() => {
  'use strict';

  if (globalThis.__WEBNOVEL_TAGFILTER_EXTENSION_BOOTED__) return;
  globalThis.__WEBNOVEL_TAGFILTER_EXTENSION_BOOTED__ = true;

  let currentUrl = location.href;
  let route = globalThis.WebnovelExtensionRoute.classify(currentUrl);
  if (route.kind === 'unsupported') return;

  const scheduleIdle =
    globalThis.requestIdleCallback ||
    ((callback) => globalThis.setTimeout(callback, 0));
  let currentSettings = null;
  const settingsPromise = globalThis.WebnovelExtensionStorage.getSettings().then((settings) => {
    currentSettings = settings;
    return settings;
  });
  const extensionApi = globalThis.browser || globalThis.chrome;
  let bootToken = 0;
  const runtimeListeners = new Set();
  globalThis.WebnovelExtensionOnRuntime = (listener) => {
    if (typeof listener !== 'function') return () => {};
    runtimeListeners.add(listener);
    if (globalThis.WebnovelExtensionRuntime) listener(globalThis.WebnovelExtensionRuntime);
    return () => runtimeListeners.delete(listener);
  };

  function notifyRuntime(runtime) {
    runtimeListeners.forEach((listener) => {
      try {
        listener(runtime);
      } catch {}
    });
  }


  function clearRuntime() {
    delete document.documentElement.dataset.webnovelTagfilter;
    delete globalThis.WebnovelExtensionRuntime;
    notifyRuntime(null);
  }

  async function boot(nextRoute, token, nextSettings = null) {
    const settings = nextSettings || currentSettings || (await settingsPromise);
    currentSettings = settings;
    if (token !== bootToken || settings.enabled === false) {
      if (settings.enabled === false) clearRuntime();
      return;
    }

    // This marker is the stable handoff for the feature modules. The shell does
    // not scan cards, observe mutations, install handlers, or add visible UI.
    document.documentElement.dataset.webnovelTagfilter = nextRoute.kind;
    globalThis.WebnovelExtensionRuntime = Object.freeze({
      route: nextRoute,
      settings,
      listWorkDeferred: !nextRoute.runListWork,
    });
    notifyRuntime(globalThis.WebnovelExtensionRuntime);
  }

  function bootCurrentRoute() {
    const nextUrl = location.href;
    if (nextUrl === currentUrl) return;
    currentUrl = nextUrl;
    route = globalThis.WebnovelExtensionRoute.classify(nextUrl);
    const token = ++bootToken;
    if (route.kind === 'unsupported') {
      clearRuntime();
      return;
    }
    if (route.runListWork) scheduleIdle(() => boot(route, token), { timeout: 1200 });
    else Promise.resolve().then(() => boot(route, token));
  }

  ['pushState', 'replaceState'].forEach((method) => {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      queueMicrotask(bootCurrentRoute);
      return result;
    };
  });
  addEventListener('popstate', bootCurrentRoute, { passive: true });
  if (extensionApi && extensionApi.storage && extensionApi.storage.onChanged) {
    extensionApi.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes.settings) return;
      const nextSettings = changes.settings.newValue || {};
      currentSettings = nextSettings;
      const token = ++bootToken;
      if (nextSettings.enabled === false) {
        clearRuntime();
        return;
      }
      if (route.runListWork) scheduleIdle(() => boot(route, token, nextSettings), { timeout: 1200 });
      else Promise.resolve().then(() => boot(route, token, nextSettings));
    });
  }

  boot(route, ++bootToken);
})();
