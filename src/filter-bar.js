(() => {
  'use strict';

  const storage = globalThis.WebnovelExtensionStorage;
  const { normalizeTag, tagSet } = globalThis.WebnovelFilterRules;
  const { onResults, resultsAnchor, setQuery } = globalThis.WebnovelExtensionListFilter;
  const { icon, button, columnsPicker } = globalThis.StoryShelfUI;
  const ID = 'storyshelf-filter-bar';
  const FIELDS = `${ID}-fields`;
  const SUGGESTIONS = `${ID}-tags`;
  const STYLE = 'storyshelf-filter-bar-style';
  const NUMBERS = [
    ['minRating', 'Min rating', 'Rating', 5, 10],
    ['minChapters', 'Min chapters', 'Chapters', Infinity, 1],
    ['minStones', 'Min power stones', 'Power stones', Infinity, 1],
  ];
  const TOGGLES = [
    ['showUnrated', 'Keep unknown ratings', 'Require known ratings'],
    ['showBlocked', 'Show blocked', 'Show blocked'],
    ['hideLibraryBooks', 'Skip books in my library', 'Skip library books'],
  ];
  const SORTS = new Map([
    ['', 'Site order'], ['rating', 'Rating high'], ['chapters', 'Chapters high'],
    ['chaptersAsc', 'Chapters low'], ['stones', 'Power stones'], ['title', 'Title A–Z'],
  ]);
  const TAGS = [['includedTags', 'Include'], ['excludedTags', 'Exclude']];
  const defaults = storage.DEFAULT_SETTINGS;
  const reset = Object.fromEntries(['filtersEnabled', 'filterMode', 'sortMode', ...[...TAGS, ...NUMBERS, ...TOGGLES].map(([key]) => key)]
    .map((key) => [key, defaults[key]]));
  let latest, ui, stopWatching, pathname;
  let writes = Promise.resolve();

  function element(tag, text, attributes = {}) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  function save(update) {
    writes = writes.then(async () => {
      const patch = typeof update === 'function' ? update(await storage.getSettings()) : update;
      if (!patch) return;
      const saved = await storage.updateSettings(patch);
      const message = saved ? '' : 'Could not save filters. Try again.';
      if (ui && ui.failure.textContent !== message) ui.failure.textContent = message;
    });
  }

  function savedTags(value) {
    return [...tagSet(value)];
  }

  function addTagInput(parent, key, label) {
    const field = parent.appendChild(element('label', `${label} tags`));
    const input = field.appendChild(element('input', '', {
      name: key, type: 'text', class: 'ss-input', placeholder: 'Type a tag', autocomplete: 'off',
      'aria-description': 'Press Enter to add a tag.',
    }));
    input.value = '';
    function add(value) {
      const names = value.split(',').map(normalizeTag).filter(Boolean);
      if (!names.length) return;
      save((settings) => {
        const previous = savedTags(settings[key]);
        const next = [...new Set([...previous, ...names])];
        return next.length === previous.length ? null : { [key]: next };
      });
      input.value = '';
    }
    input.addEventListener('keydown', (event) => {
      if (event.isComposing || !['Enter', ','].includes(event.key)) return;
      event.preventDefault();
      add(input.value);
    });
    input.addEventListener('input', (event) => {
      if (!event.isComposing && input.value.includes(',')) add(input.value);
    });
    input.addEventListener('change', () => add(input.value));
    input.addEventListener('paste', (event) => {
      const text = event.clipboardData?.getData('text/plain');
      if (!text?.includes(',')) return;
      event.preventDefault();
      add(input.value.slice(0, input.selectionStart ?? 0) + text + input.value.slice(input.selectionEnd ?? input.value.length));
    });
    return input;
  }

  function createBar() {
    const root = element('section', '', { id: ID, class: 'ss-filterbar', 'aria-label': 'StoryShelf filters' });
    const row = root.appendChild(element('div', '', { class: 'ss-filterbar-row' }));
    const title = row.appendChild(element('strong', '', { class: 'ss-filterbar-title' }));
    title.append(icon('filters'), 'Filters');
    const searchLabel = row.appendChild(element('label', '', { class: 'ss-filterbar-search' }));
    searchLabel.append(icon('search'));
    const searchInput = searchLabel.appendChild(element('input', '', { name: 'search', type: 'search', class: 'ss-input', placeholder: 'Search', 'aria-label': 'Search title, author, or description', autocomplete: 'off' }));
    const count = row.appendChild(element('span', '', { role: 'status', class: 'ss-muted ss-num' }));
    const modes = row.appendChild(element('div', '', { class: 'ss-filterbar-modes', role: 'group', 'aria-label': 'Filtered books' }));
    const modeButtons = ['hide', 'dim'].map((mode) => {
      const control = modes.appendChild(button(mode === 'hide' ? 'Hide' : 'Dim', { variant: 'ghost', pressed: false }));
      control.addEventListener('click', () => save({ filterMode: mode }));
      return control;
    });
    const checks = new Map();
    const values = new Map();
    const chipButtons = new Map();
    let suggestionsSeen;

    function checkbox(parent, key, text, role) {
      const label = parent.appendChild(element('label', '', { class: 'ss-filterbar-toggle' }));
      const input = label.appendChild(element('input', '', { type: 'checkbox', name: key }));
      if (role) {
        input.setAttribute('role', role);
        input.setAttribute('aria-label', text);
        input.title = text;
        input.className = 'ss-switch';
      } else label.appendChild(element('span', text));
      input.addEventListener('change', () => save({ [key]: input.checked }));
      checks.set(key, input);
    }
    checkbox(row, 'filtersEnabled', 'Enable filters', 'switch');
    const expand = row.appendChild(button('Expand filters', { iconName: 'chevron', iconOnly: true }));
    expand.setAttribute('aria-controls', FIELDS);
    expand.setAttribute('aria-expanded', 'false');
    const settingsButton = row.appendChild(button('StoryShelf settings', { iconName: 'settings', iconOnly: true }));
    settingsButton.addEventListener('click', () => globalThis.StoryShelfSettings.toggle());
    const chips = row.appendChild(element('div', '', { class: 'ss-filterbar-chips' }));
    const fields = root.appendChild(element('div', '', { id: FIELDS, class: 'ss-filterbar-fields ss-surface', hidden: '' }));
    // The "Filters" label is a larger target for the same toggle; the chevron stays the keyboard control.
    title.addEventListener('click', () => expand.click());
    expand.addEventListener('click', () => {
      const open = fields.hasAttribute('hidden');
      if (open) fields.removeAttribute('hidden');
      else fields.setAttribute('hidden', '');
      expand.setAttribute('aria-expanded', String(open));
      expand.title = open ? 'Collapse filters' : 'Expand filters';
      expand.setAttribute('aria-label', expand.title);
    });

    function paintQuery() {
      setQuery(searchInput.value);
      paintSettings(current);
    }
    searchInput.value = '';
    searchInput.addEventListener('input', (event) => { if (!event.isComposing) paintQuery(); });
    searchInput.addEventListener('compositionend', paintQuery);
    const tagInputs = TAGS.map(([key, label]) => addTagInput(fields, key, label));
    for (const [key, label, , max, precision] of NUMBERS) {
      const field = fields.appendChild(element('label', label));
      const input = field.appendChild(element('input', '', { class: 'ss-input ss-num', type: 'number', name: key, min: '0', step: String(1 / precision) }));
      if (max !== Infinity) input.setAttribute('max', String(max));
      input.addEventListener('change', () => {
        const raw = Number(input.value);
        const value = Number.isFinite(raw) ? Math.round(Math.max(0, Math.min(max, raw)) * precision) / precision : 0;
        input.value = String(value);
        save({ [key]: value });
      });
      values.set(key, input);
    }
    const sort = fields.appendChild(element('label', 'Sort')).appendChild(element('select', '', { name: 'sortMode', class: 'ss-input' }));
    for (const [value, label] of SORTS) sort.appendChild(element('option', label, { value }));
    sort.addEventListener('change', () => save({ sortMode: sort.value }));
    values.set('sortMode', sort);
    // Cards per row only applies to the card grid, so the field hides while the grid is off.
    const columnsField = fields.appendChild(element('label', 'Cards per row'));
    const columns = columnsField.appendChild(columnsPicker('Cards per row'));
    columns.setAttribute('name', 'browseColumns');
    columns.addEventListener('change', () => save({ browseColumns: Number(columns.value) }));
    values.set('browseColumns', columns);
    const options = fields.appendChild(element('div', '', { class: 'ss-filterbar-options' }));
    for (const [key, label] of TOGGLES) checkbox(options, key, label);
    const resetButton = options.appendChild(button('Reset', { iconName: 'refresh' }));
    resetButton.setAttribute('data-reset-filters', '');
    function clearQuery() {
      if (!searchInput.value) return;
      searchInput.value = '';
      paintQuery();
    }
    resetButton.addEventListener('click', () => { clearQuery(); save(reset); });
    const failure = root.appendChild(element('div', '', { role: 'alert' }));
    const datalist = root.appendChild(element('datalist', '', { id: SUGGESTIONS }));
    const empty = root.appendChild(element('p', 'No books match. Remove a rule or clear filters.', { class: 'ss-filterbar-empty ss-muted', hidden: '' }));
    let current;

    function paintSettings(settings) {
      current = settings;
      for (const [index, control] of modeButtons.entries()) {
        const pressed = String(index === Number(settings.filterMode === 'dim'));
        if (control.getAttribute('aria-pressed') !== pressed) control.setAttribute('aria-pressed', pressed);
      }
      for (const [key, input] of checks) if (input.checked !== !!settings[key]) input.checked = !!settings[key];
      if (columnsField.hidden !== !settings.cardGrid) columnsField.hidden = !settings.cardGrid;
      for (const [key, input] of values) {
        const value = String(settings[key] ?? defaults[key]);
        if (input.value !== value) input.value = value;
      }
      const active = new Set();
      function chip(key, text, tag, state) {
        const id = `${key}:${text}`;
        active.add(id);
        if (chipButtons.has(id)) return;
        const item = chips.appendChild(element('span', text, { class: 'ss-chip ss-num' }));
        if (state) item.dataset.state = state;
        const remove = item.appendChild(button(`Remove ${text}`, { iconName: 'close', size: 'sm', variant: 'ghost', iconOnly: true }));
        chipButtons.set(id, item);
        remove.addEventListener('click', () => {
          if (document.activeElement === remove) (item.nextElementSibling?.querySelector('button') || expand).focus();
          if (tag) save((stored) => ({ [key]: savedTags(stored[key]).filter((value) => value !== tag) }));
          else save({ [key]: defaults[key] });
        });
      }
      for (const [key, label] of TAGS) for (const tag of savedTags(settings[key])) chip(key, `${label}: ${tag}`, tag, label.toLowerCase());
      for (const [key, , label] of NUMBERS) if (settings[key] > 0) chip(key, `${label}: ${settings[key]}+`);
      for (const [key, , label] of TOGGLES) if (settings[key] !== defaults[key]) chip(key, label);
      if (settings.sortMode && SORTS.has(settings.sortMode)) chip('sortMode', SORTS.get(settings.sortMode));
      for (const [id, button] of chipButtons) {
        if (active.has(id)) continue;
        button.remove();
        chipButtons.delete(id);
      }
    }

    function paintResults({ visible, total, tags, supportsTags }) {
      const text = `Showing ${visible} of ${total}`;
      if (count.textContent !== text) count.textContent = text;
      if (empty.hasAttribute('hidden') !== (!total || visible !== 0)) {
        if (!total || visible !== 0) empty.setAttribute('hidden', '');
        else empty.removeAttribute('hidden');
      }
      if (root.hasAttribute('data-ss-no-tags') === supportsTags) {
        if (supportsTags) root.removeAttribute('data-ss-no-tags');
        else root.setAttribute('data-ss-no-tags', '');
        for (const { parentElement } of tagInputs) {
          if (supportsTags) parentElement.removeAttribute('hidden');
          else parentElement.setAttribute('hidden', '');
        }
      }
      if (tags === suggestionsSeen) return;
      suggestionsSeen = tags;
      for (const input of tagInputs) {
        if (tags.length) input.setAttribute('list', SUGGESTIONS);
        else if (input.hasAttribute('list')) input.removeAttribute('list');
      }
      datalist.replaceChildren(...tags.map((value) => {
        const option = element('option');
        option.value = value;
        return option;
      }));
    }

    return { root, failure, paintSettings, paintResults, clearQuery };
  }

  function mount() {
    if (!ui || ui.root.isConnected) return;
    const anchor = resultsAnchor();
    if (anchor) anchor.parentElement.insertBefore(ui.root, anchor);
  }

  onResults((results) => {
    latest = results;
    if (!ui) return;
    ui.paintResults(results);
    mount();
  });

  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    if (runtime?.route.kind !== 'list') {
      stopWatching?.();
      stopWatching = null;
      ui?.root.remove();
      ui = null;
      document.getElementById(STYLE)?.remove();
      return;
    }
    if (!ui) {
      ui = createBar();
      stopWatching = globalThis.WebnovelExtensionOnDomChange(mount);
      globalThis.WebnovelExtensionAddStyle(STYLE, `
        .ss-filterbar { margin-block-end:16px; padding:8px 8px 8px 16px; min-width:0; border:0;
          border-radius:var(--ss-r-lg); background:var(--ss-surface); color:var(--ss-text); font:400 13px/1.4 var(--ss-font); }
        .ss-filterbar-row,.ss-filterbar-title,.ss-filterbar-modes,.ss-filterbar-options,.ss-filterbar-toggle {
          display:flex; align-items:center; gap:8px; }
        .ss-filterbar-row { flex-wrap:wrap; }
        .j_bookList > .ss-filterbar { width:min(100%,980px); margin-inline:auto; box-sizing:border-box; }
        html.ss-grid .j_bookList > .ss-filterbar { width:min(calc(100% - 24px),1160px); }
        html.ss-wide .j_bookList > .ss-filterbar { width:min(90vw,1800px); }
        .ss-filterbar-title { font-weight:700; cursor:pointer; user-select:none; }
        .ss-filterbar-title .ss-icon { color:var(--ss-accent); }
        .ss-filterbar-chips { display:flex; flex-wrap:wrap; align-items:center; gap:4px; min-width:0; flex:1 1 100%; padding:0; }
        .ss-filterbar-chips:empty { display:none; }
        .ss-filterbar-chips .ss-chip { flex:none; height:28px; padding-inline-end:0; cursor:default; text-decoration:none; }
        .ss-filterbar-chips .ss-chip button { width:24px; height:24px; color:inherit; }
        .ss-filterbar-chips .ss-chip .ss-icon { width:12px; height:12px; }
        .ss-filterbar-row .ss-num { white-space:nowrap; }
        .ss-filterbar-modes { padding:2px; gap:0; border:0; border-radius:999px; background:var(--ss-surface-2); }
        .ss-filterbar-modes .ss-btn, .ss-filterbar-row > .ss-btn--icon { border-color:transparent; }
        .ss-filterbar-row > .ss-btn--icon { background:var(--ss-surface-2); }
        .ss-filterbar[data-ss-no-tags] .ss-chip[data-state] { display:none; }
        .ss-filterbar-row [aria-expanded="true"] .ss-icon { transform:rotate(180deg); }
        .ss-filterbar-fields:not([hidden]) { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));
          align-items:end; gap:8px 12px; margin-block-start:8px; padding:12px 8px 4px 0; background:none; box-shadow:none; border-radius:0; }
        .ss-filterbar-fields > label:not([hidden]) { display:grid; gap:4px; min-inline-size:0; }
        .ss-filterbar-fields input,.ss-filterbar-fields select { min-inline-size:0; }
        .ss-filterbar-search { position:relative; flex:1 1 160px; min-width:140px; max-width:320px; margin-inline-end:auto; }
        .ss-filterbar-search .ss-icon { position:absolute; inset:8px auto auto 12px; color:var(--ss-text-2); pointer-events:none; }
        .ss-filterbar-search input { width:100%; border:0; border-radius:999px; background:var(--ss-surface-2); padding-inline-start:34px; }
        .ss-filterbar-options { grid-column:1 / -1; flex-wrap:wrap; gap:8px 16px; }
        .ss-filterbar-toggle { min-height:28px; }
        .ss-filterbar-toggle input:not(.ss-switch) { accent-color:var(--ss-accent); }
        .ss-filterbar-options button { margin-inline-start:auto; }
        .ss-filterbar-empty,.ss-filterbar [role="alert"]:not(:empty) { margin:8px 0 0; }
        @media (pointer:coarse) { .ss-filterbar .ss-input { font-size:16px; } }
      `);
    }
    if (pathname !== location.pathname) {
      pathname = location.pathname;
      ui.clearQuery();
    }
    ui.paintSettings(runtime.settings);
    ui.paintResults(latest);
    mount();
  });
})();
