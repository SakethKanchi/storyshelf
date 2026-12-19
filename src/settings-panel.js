(() => {
  'use strict';

  const storage = globalThis.WebnovelExtensionStorage;
  const assets = globalThis.StoryShelfPanelAssets;
  const ui = globalThis.StoryShelfUI;
  const SWITCHES = [
    ['enabled-toggle', 'enabled'], ['cleanup-toggle', 'cleanup'], ['wide-layout-toggle', 'wideLayout'],
    ['card-grid-toggle', 'cardGrid'], ['reader-justify-toggle', 'readerJustify'],
    ['reader-hide-comments-toggle', 'readerHideComments'],
  ];
  const COLORS = [['reader-text-color', 'readerTextColor'], ['reader-background', 'readerBackground']];
  const NUMBERS = [
    ['reader-width', 'readerWidth', 320, 3000],
    ['reader-font-size', 'readerFontSize', 10, 48],
    ['reader-line-height', 'readerLineHeight', 1, 3],
  ];
  let host, root, opener;
  let unblocking = Promise.resolve();
  const byId = (id) => root.getElementById(id);
  const status = (message) => { byId('status-text').textContent = message; };

  async function save(patch, message = 'Preference saved.') {
    const panel = root;
    const saved = await storage.updateSettings(patch);
    if (root === panel && panel) status(saved ? message : 'Could not save preference. Try again.');
    return saved;
  }

  function paintTheme(theme) {
    host.classList.toggle('ss-dark', !!ui.THEMES.find(({ id }) => id === theme)?.dark);
    host.dataset.ssTheme = theme;
    for (const button of byId('theme-options').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.theme === theme));
    }
  }

  function paintAuthors(authors) {
    const list = byId('blocked-authors');
    list.replaceChildren(...authors.map(({ id, name }) => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = name || id;
      const unblock = ui.button('Unblock');
      unblock.setAttribute('aria-label', `Unblock ${label.textContent}`);
      unblock.addEventListener('click', () => {
        const panel = root;
        unblock.disabled = true;
        unblocking = unblocking.then(async () => {
          if (root !== panel) return;
          const latest = await storage.getSettings();
          const saved = await save({ blockedAuthors: latest.blockedAuthors.filter((author) => author.id !== id) }, 'Author unblocked.');
          if (!saved) unblock.disabled = false;
          else if (root === panel) {
            paintAuthors(saved.blockedAuthors);
            (list.querySelector('button') || byId('ss-blocked-title')).focus();
          }
        });
        return unblocking;
      });
      row.append(label, unblock);
      return row;
    }));
    byId('blocked-authors-empty').hidden = authors.length > 0;
  }

  function bindSiteAndSwitches(settings) {
    for (const [id, key] of SWITCHES) {
      const input = byId(id);
      input.checked = settings[key];
      input.addEventListener('change', async () => {
        const checked = input.checked;
        if (!await save({ [key]: checked }) && input.checked === checked) input.checked = !checked;
      });
    }
    for (const { id, label, swatch } of ui.THEMES) {
      const button = byId('theme-options').appendChild(ui.button(label, { variant: 'ghost', pressed: false }));
      button.dataset.theme = id;
      const dots = document.createElement('span');
      dots.className = 'ss-theme-swatch';
      for (const color of swatch) dots.appendChild(document.createElement('i')).style.background = color;
      button.prepend(dots);
      button.addEventListener('click', async () => {
        const panel = root;
        const saved = await save({ theme: button.dataset.theme });
        if (saved && root === panel) paintTheme(saved.theme);
      });
    }
    paintTheme(settings.theme);
    paintAuthors(settings.blockedAuthors);
  }

  function bindReader(settings) {
    for (const [id, key, min, max] of NUMBERS) {
      const input = byId(id);
      input.value = settings[key] || '';
      input.addEventListener('change', async () => {
        const value = Number(input.value);
        const next = Number.isFinite(value) && value > 0 ? Math.min(max, Math.max(min, value)) : 0;
        input.value = next || '';
        await save({ [key]: next });
      });
    }
    for (const [id, key] of COLORS) {
      const input = byId(id);
      const reset = byId(`${id}-reset`);
      function paintColor(value) {
        if (value) input.value = value;
        input.dataset.default = String(!value);
        reset.disabled = !value;
      }
      paintColor(settings[key]);
      input.addEventListener('change', async () => {
        const value = input.value;
        if (await save({ [key]: value })) paintColor(value);
      });
      reset.addEventListener('click', async () => {
        if (await save({ [key]: '' }, 'Default color restored.')) {
          paintColor('');
          input.focus();
        }
      });
    }

    const fileInput = byId('reader-font-file');
    const choose = byId('reader-font-choose');
    choose.addEventListener('click', () => fileInput.click());
    const remove = byId('reader-font-remove');
    const name = byId('reader-font-name');
    const reader = globalThis.StoryShelfReader;
    function paintFont(font) {
      name.textContent = font ? `Using ${font.name}.` : 'Using WebNovel’s font.';
      remove.disabled = !font;
    }
    paintFont(settings.readerFont);
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      const panel = root;
      try {
        const dataUrl = await readDataUrl(file);
        await reader.loadFontFace(dataUrl);
        if (!await storage.set(reader.FONT_DATA_KEY, dataUrl)) throw new Error('Font storage failed');
      } catch {
        if (root === panel) status('Could not use that font file.');
        return;
      }
      const saved = await save({ readerFont: { name: file.name, savedAt: Date.now() } }, 'Font saved.');
      if (saved) paintFont(saved.readerFont);
    });
    remove.addEventListener('click', async () => {
      if (await save({ readerFont: null }, 'Font removed.')) {
        await storage.set(reader.FONT_DATA_KEY, null);
        paintFont(null);
        choose.focus();
      }
    });
  }

  function readDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function bindTabs() {
    const tabs = [...root.querySelectorAll('.ss-settings-tab')];
    function showView(view) {
      for (const tab of tabs) {
        const active = tab.dataset.view === view;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        byId(`view-${tab.dataset.view}`).hidden = !active;
      }
    }
    for (const [index, tab] of tabs.entries()) {
      tab.addEventListener('click', () => showView(tab.dataset.view));
      tab.addEventListener('keydown', (event) => {
        const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1)
          : ['ArrowLeft', 'ArrowRight'].includes(event.key) ? tabs[1 - index] : null;
        if (!next) return;
        event.preventDefault();
        showView(next.dataset.view);
        next.focus();
      });
    }
    const route = globalThis.WebnovelExtensionRoute.classify(location.href);
    showView(route.kind === 'chapter' ? 'reader' : 'site');
  }

  function close() {
    host?.remove();
    host = root = null;
    for (const entry of document.querySelectorAll('.ss-header-settings')) entry.setAttribute('aria-expanded', 'false');
    if (opener?.isConnected) opener.focus();
    opener = null;
  }

  async function open() {
    if (host) return;
    opener = document.activeElement;
    const panel = host = document.createElement('div');
    host.id = 'storyshelf-settings-host';
    host.className = 'ss-settings-host';
    // Opens below the site header so the header button stays clickable and can close it again.
    const header = document.querySelector('.g_header, .cha-header')?.getBoundingClientRect();
    if (header?.bottom > 0) host.style.setProperty('--ss-panel-top', `${Math.round(header.bottom) + 8}px`);
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${ui.css}${assets.css}</style>${assets.html}`;

    bindTabs();
    const closeButton = byId('close-panel');
    closeButton.append(ui.icon('close'));
    closeButton.addEventListener('click', close);
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.stopPropagation();
        close();
      }
    });
    const library = byId('open-library');
    library.prepend(ui.icon('book'));
    library.addEventListener('click', () => {
      close();
      globalThis.StoryShelfLibrary.open();
    });
    const settings = await storage.getSettings();
    if (host !== panel) return;
    bindSiteAndSwitches(settings);
    bindReader(settings);
    document.documentElement.appendChild(host);
    for (const entry of document.querySelectorAll('.ss-header-settings')) entry.setAttribute('aria-expanded', 'true');
    closeButton.focus();
  }

  const toggle = () => (host ? close() : open());

  const HEADER_LIBRARY = '.g_header .fr > a.g_hd_link[href="/library"], .cha-header .cha-hd-sd > a.g_hd_link[href="/library"]';
  function mountHeaderButton() {
    for (const library of document.querySelectorAll(HEADER_LIBRARY)) {
      if (library.nextElementSibling?.classList.contains('ss-header-settings')) continue;
      // Reuses WebNovel's header link classes so it matches the Library link beside it.
      const entry = document.createElement('button');
      entry.type = 'button';
      entry.className = 'ss-header-settings g_hd_link fl';
      entry.title = 'StoryShelf settings';
      entry.setAttribute('aria-haspopup', 'dialog');
      entry.setAttribute('aria-expanded', String(!!host));
      entry.appendChild(document.createElement('strong')).textContent = 'StoryShelf';
      entry.addEventListener('click', toggle);
      library.after(entry);
    }
  }

  globalThis.WebnovelExtensionAddStyle?.('storyshelf-header-settings',
    '.ss-header-settings{border:0;background:none;color:inherit;font-family:inherit;cursor:pointer}.cha-header .ss-header-settings{margin-inline-end:16px}');
  globalThis.StoryShelfSettings = Object.freeze({ open, close, toggle });
  // Kept on every page, including when StoryShelf is turned off, so it can be turned back on.
  globalThis.WebnovelExtensionOnRuntime?.(mountHeaderButton);
  if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('StoryShelf settings', toggle);
})();
