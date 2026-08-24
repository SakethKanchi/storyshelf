(() => {
  'use strict';

  const storage = globalThis.WebnovelExtensionStorage;
  if (!storage || typeof globalThis.WebnovelExtensionOnRuntime !== 'undefined') return;

  const listeners = new Set();
  let runtime = null;
  globalThis.WebnovelExtensionOnRuntime = (listener) => {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    if (runtime) listener(runtime);
    return () => listeners.delete(listener);
  };

  storage.getSettings().then((settings) => {
    runtime = Object.freeze({ route: { kind: 'library', runListWork: false }, settings });
    listeners.forEach((listener) => listener(runtime));
  });
})();
