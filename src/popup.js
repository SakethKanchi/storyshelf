(() => {
  'use strict';

  const extensionApi = globalThis.browser || globalThis.chrome;
  const DEFAULT_SETTINGS = {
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
  };

  let settings = { ...DEFAULT_SETTINGS };
  const toggle = document.getElementById('enabled-toggle');
  const stateLabel = document.getElementById('state-label');
  const stateCopy = document.getElementById('state-copy');
  const statusText = document.getElementById('status-text');
  const statusDot = document.getElementById('status-dot');
  const filterCount = document.getElementById('filter-count');

  function setStatus(message, muted = false) {
    statusText.textContent = message;
    statusDot.classList.toggle('is-muted', muted);
  }

  function paintDesk() {
    const enabled = settings.enabled !== false;
    toggle.checked = enabled;
    stateLabel.textContent = enabled ? 'on' : 'paused';
    stateCopy.textContent = enabled
      ? 'Quietly active on supported pages.'
      : 'Nothing changes until you turn it back on.';
  }

  function activeFilterCount() {
    return (
      settings.excludedTags.length +
      settings.includedTags.length +
      (settings.minRating > 0 ? 1 : 0) +
      (settings.minChapters > 0 ? 1 : 0) +
      (settings.minStones > 0 ? 1 : 0) +
      (settings.sortMode ? 1 : 0) +
      (!settings.showUnrated ? 1 : 0) +
      (settings.showBlocked ? 1 : 0) +
      (settings.hideLibraryBooks ? 1 : 0)
    );
  }

  function paintFilterCount() {
    filterCount.textContent = String(activeFilterCount());
  }

  function paintFilters() {
    document.getElementById('filters-enabled').checked = settings.filtersEnabled !== false;
    document.getElementById('min-rating').value = settings.minRating || '';
    document.getElementById('min-chapters').value = settings.minChapters || '';
    document.getElementById('min-stones').value = settings.minStones || '';
    document.getElementById('sort-mode').value = settings.sortMode || '';
    document.getElementById('show-unrated').checked = settings.showUnrated !== false;
    document.getElementById('show-blocked').checked = settings.showBlocked === true;
    document.getElementById('hide-library-books').checked = settings.hideLibraryBooks === true;
    renderTags('exclude');
    renderTags('include');
    paintFilterCount();
  }

  function renderTags(kind) {
    const list = document.getElementById(`${kind}-tags`);
    const values = kind === 'exclude' ? settings.excludedTags : settings.includedTags;
    list.replaceChildren();
    values.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = `tag-chip${kind === 'include' ? ' include' : ''}`;
      chip.textContent = tag;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove ${tag}`);
      remove.addEventListener('click', () => removeTag(kind, tag));
      chip.append(remove);
      list.append(chip);
    });
  }

  async function saveSettings(message = 'Preference saved.') {
    const saved = await globalThis.WebnovelExtensionStorage.set('settings', settings);
    if (!saved) {
      setStatus('Could not save preference.', true);
      return false;
    }
    paintDesk();
    paintFilterCount();
    setStatus(message);
    return true;
  }

  async function addTag(kind) {
    const input = document.getElementById(`${kind}-tag-input`);
    const tags = input.value
      .split(',')
      .map((value) => value.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    if (!tags.length) return;
    const key = kind === 'exclude' ? 'excludedTags' : 'includedTags';
    const existing = new Set(settings[key].map((value) => value.toLowerCase()));
    const additions = [];
    tags.forEach((tag) => {
      const normalized = tag.toLowerCase();
      if (existing.has(normalized)) return;
      existing.add(normalized);
      additions.push(tag);
    });
    if (!additions.length) {
      input.value = '';
      setStatus('Those tags are already on the desk.', true);
      return;
    }
    settings[key] = [...settings[key], ...additions];
    input.value = '';
    renderTags(kind);
    await saveSettings(`${additions.length} ${kind === 'exclude' ? 'excluded' : 'required'} tag${additions.length === 1 ? '' : 's'} saved.`);
  }

  async function removeTag(kind, tag) {
    const key = kind === 'exclude' ? 'excludedTags' : 'includedTags';
    settings[key] = settings[key].filter((value) => value !== tag);
    renderTags(kind);
    await saveSettings('Tag rule removed.');
  }

  function bindTagEntry(kind) {
    const input = document.getElementById(`${kind}-tag-input`);
    document.getElementById(`add-${kind}-tag`).addEventListener('click', () => addTag(kind));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addTag(kind);
      }
    });
  }

  function bindFilterInputs() {
    document.getElementById('filters-enabled').addEventListener('change', async (event) => {
      settings.filtersEnabled = event.target.checked;
      await saveSettings(event.target.checked ? 'Browse filters enabled.' : 'Browse filters paused.');
    });

    const numberFields = [
      ['min-rating', 'minRating', 0, 5],
      ['min-chapters', 'minChapters', 0, Number.MAX_SAFE_INTEGER],
      ['min-stones', 'minStones', 0, Number.MAX_SAFE_INTEGER],
    ];
    numberFields.forEach(([id, key, min, max]) => {
      document.getElementById(id).addEventListener('change', async (event) => {
        const value = Number(event.target.value);
        settings[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
        event.target.value = settings[key] || '';
        paintFilterCount();
        await saveSettings('Threshold saved.');
      });
    });

    document.getElementById('sort-mode').addEventListener('change', async (event) => {
      settings.sortMode = event.target.value;
      await saveSettings('Sort order saved.');
    });

    [
      ['show-unrated', 'showUnrated', 'Unknown-rating rule saved.'],
      ['show-blocked', 'showBlocked', 'Blocked-book rule saved.'],
      ['hide-library-books', 'hideLibraryBooks', 'Library rule saved.'],
    ].forEach(([id, key, message]) => {
      document.getElementById(id).addEventListener('change', async (event) => {
        settings[key] = event.target.checked;
        await saveSettings(message);
      });
    });
  }

  function showView(view) {
    document.querySelectorAll('.view-tab').forEach((tab) => {
      const active = tab.dataset.view === view;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.view').forEach((panel) => {
      panel.hidden = panel.id !== `view-${view}`;
      panel.classList.toggle('is-active', panel.id === `view-${view}`);
    });
  }

  function bindViews() {
    document.querySelectorAll('.view-tab').forEach((tab) => {
      const view = tab.dataset.view;
      tab.id = `tab-${view}`;
      tab.addEventListener('click', () => showView(view));
    });
  }

  function libraryUrl() {
    return extensionApi && extensionApi.runtime && typeof extensionApi.runtime.getURL === 'function'
      ? extensionApi.runtime.getURL('src/library.html')
      : null;
  }

  function openLibrary() {
    const url = libraryUrl();
    if (extensionApi && extensionApi.runtime && typeof extensionApi.runtime.sendMessage === 'function') {
      Promise.resolve(extensionApi.runtime.sendMessage({ type: 'open-library' })).then((response) => {
        if (response === undefined && url) openUrl(url);
        else if (response === undefined && !url) setStatus('Could not open the library.', true);
      }).catch(() => {
        if (url) openUrl(url);
        else setStatus('Could not open the library.', true);
      });
      return;
    }
    if (url) {
      openUrl(url);
      return;
    }
    setStatus('Could not open the library.', true);
  }

  function openUrl(url) {
    if (extensionApi && extensionApi.tabs && typeof extensionApi.tabs.create === 'function') {
      try {
        const result = extensionApi.tabs.create({ url, active: true });
        Promise.resolve(result).catch(() => setStatus('Could not open the Webnovel tab.', true));
        return;
      } catch {}
    }
    if (typeof globalThis.open === 'function') {
      try {
        const opened = globalThis.open(url, '_blank');
        if (opened) return;
      } catch {}
    }
    setStatus('Could not open the Webnovel tab.', true);
  }
  function isWebnovelPage(url) {
    try {
      const parsed = new URL(String(url || ''));
      return parsed.protocol === 'https:'
        && (parsed.hostname === 'webnovel.com' || parsed.hostname.endsWith('.webnovel.com'));
    } catch {
      return false;
    }
  }

  function openFiltersForActiveTab() {
    if (!extensionApi || !extensionApi.tabs || typeof extensionApi.tabs.query !== 'function') return;
    Promise.resolve(extensionApi.tabs.query({ active: true, currentWindow: true }))
      .then((tabs) => {
        if (Array.isArray(tabs) && tabs[0] && isWebnovelPage(tabs[0].url)) showView('filters');
      })
      .catch(() => {});
  }


  toggle.addEventListener('change', async () => {
    settings.enabled = toggle.checked;
    await saveSettings(settings.enabled ? 'Preference saved.' : 'Paused until you re-enable it.');
  });

  document.getElementById('open-library').addEventListener('click', openLibrary);
  document.getElementById('open-browse').addEventListener('click', () => {
    openUrl('https://www.webnovel.com/stories/novel-fantasy');
  });
  document.getElementById('reset-filters').addEventListener('click', async () => {
    settings = {
      ...settings,
      ...DEFAULT_SETTINGS,
      enabled: settings.enabled,
    };
    paintFilters();
    await saveSettings('Filter desk reset.');
  });

  bindViews();
  bindTagEntry('exclude');
  bindTagEntry('include');
  bindFilterInputs();
  openFiltersForActiveTab();

  globalThis.WebnovelExtensionStorage.getSettings()
    .then((stored) => {
      settings = { ...DEFAULT_SETTINGS, ...stored };
      settings.excludedTags = Array.isArray(settings.excludedTags) ? settings.excludedTags : [];
      settings.includedTags = Array.isArray(settings.includedTags) ? settings.includedTags : [];
      paintDesk();
      paintFilters();
      setStatus(settings.enabled === false ? 'Paused by your choice.' : 'Ready for Webnovel pages.', settings.enabled === false);
    })
    .catch(() => {
      paintDesk();
      paintFilters();
      setStatus('Could not read saved preference.', true);
    });
})();
