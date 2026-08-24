(() => {
  'use strict';

  const extensionApi = globalThis.browser || globalThis.chrome;
  if (!extensionApi || !extensionApi.runtime || !extensionApi.runtime.onInstalled) return;

  extensionApi.runtime.onInstalled.addListener(({ reason }) => {
    if (reason !== 'install') return;
    extensionApi.storage.local.set({
      settings: { enabled: true },
      schemaVersion: 1,
    });
  });

  if (extensionApi.runtime.onMessage && extensionApi.tabs && typeof extensionApi.tabs.create === 'function') {
    extensionApi.runtime.onMessage.addListener((message) => {
      if (!message || message.type !== 'open-library') return undefined;
      const url = extensionApi.runtime.getURL('src/library.html');
      return Promise.resolve(extensionApi.tabs.create({ url, active: true }));
    });
  }
})();
