(() => {
  'use strict';

  const storage = globalThis.WebnovelExtensionStorage;
  const canonicalBookId = globalThis.WebnovelBookState.canonicalBookId;
  const catalogs = new Map();
  const root = document.documentElement;
  let active = null;
  let fontWrite = Promise.resolve();

  globalThis.WebnovelExtensionAddStyle('storyshelf-reader-tools', `
html.ss-reader-justify .cha-words p {text-align:justify!important}
html.ss-reader-no-comments :is(.cha-page .para-comment,.cha-page .para-comment_num,.cha-page .j_open_para_comment,.cha-page .j_para_comment_count) {display:none!important}
.ss-reader-progress {position:fixed;inset:0 0 auto;height:3px;background:var(--ss-accent);transform:scaleX(0);transform-origin:left;pointer-events:none;z-index:10000}
.cha-header .ss-reader-contents {float:left;margin-inline-end:8px;background:var(--ss-accent-soft);color:var(--ss-accent-text);font-size:12px}
.cha-header .ss-reader-contents:hover {background:var(--ss-surface-2)}
body > .ss-reader-contents {position:fixed;inset:64px 16px auto auto;z-index:10}
.ss-reader-toc {position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(680px,calc(100% - 32px));max-height:min(84dvh,760px);padding:0;overflow:hidden;border:0;border-radius:var(--ss-r-lg);font:400 14px/1.4 var(--ss-font);overscroll-behavior:contain}
.ss-reader-toc[open] {display:flex;flex-direction:column}
.ss-reader-toc::backdrop {background:color-mix(in srgb,var(--ss-bg) 72%,transparent);overflow:hidden;overscroll-behavior:contain}
.ss-reader-toc :is(.ss-reader-toc-head,.ss-reader-toc-search,.ss-reader-toc-foot) {display:flex;align-items:center;gap:12px;padding:12px 16px}
.ss-reader-toc-head {justify-content:space-between}
.ss-reader-toc-head h1 {margin:0;font-size:20px}
.ss-reader-toc-head p {margin:4px 0 0;overflow-wrap:anywhere}
.ss-reader-toc-head button {flex:none}
.ss-reader-toc-search {padding-block:0 12px!important}
.ss-reader-toc-field {position:relative;flex:1;display:flex}
.ss-reader-toc-field .ss-icon {position:absolute;inset:8px auto auto 12px;color:var(--ss-text-2);pointer-events:none}
.ss-reader-toc-field .ss-input {flex:1;padding-inline-start:36px;border-radius:999px}
.ss-reader-toc-status {font-size:12px;text-align:end}
.ss-reader-toc-list {min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 8px;scrollbar-gutter:stable;scroll-padding-block-start:40px}
.ss-reader-toc-volume + .ss-reader-toc-volume {margin-top:4px}
.ss-reader-toc-volume summary {position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;min-height:36px;padding:4px 8px;border-radius:var(--ss-r-sm);background:var(--ss-surface-2);color:var(--ss-text);font-weight:600;cursor:pointer}
.ss-reader-toc-volume summary::-webkit-details-marker {display:none}
.ss-reader-toc-volume:not([open]) .ss-icon {rotate:-90deg}
.ss-reader-toc-volume summary > :last-child {margin-inline-start:auto;flex:none;font-size:12px;font-weight:400}
.ss-reader-toc-list ol {list-style:none;margin:0;padding:4px 0 8px}
.ss-reader-toc-list a {display:grid;grid-template-columns:4ch minmax(0,1fr) auto;gap:8px;align-items:center;min-height:32px;padding:4px 8px;color:var(--ss-text);border-radius:999px;text-decoration:none;overflow-wrap:anywhere}
.ss-reader-toc-list a > .ss-num {text-align:end}
.ss-reader-toc-chapter {display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
.ss-reader-toc-list a:hover {background:var(--ss-surface-2)}
.ss-reader-toc-list a[aria-current=page] {background:var(--ss-accent-soft);color:var(--ss-accent-text)}
.ss-reader-toc-list :is(a,summary):focus-visible {outline:2px solid var(--ss-accent);outline-offset:-2px}
.ss-reader-toc-message {padding:24px 8px;text-align:center}
.ss-reader-toc-foot {justify-content:flex-end;font-size:12px}
.ss-reader-toc-foot a {color:var(--ss-accent-text)}
.ss-reader-toc [hidden] {display:none}
  `);

  function element(tag, cssClass, text) {
    const node = document.createElement(tag);
    if (cssClass) node.className = cssClass;
    if (text) node.textContent = text;
    return node;
  }

  const chapterId = (segment) => /(?:^|_)(\d+)$/.exec(segment)?.[1];

  function chapterPath(href, bookId) {
    if (!href) return null;
    try {
      const url = new URL(href, location.href);
      const parts = /^\/book\/([^/]+)\/([^/]+)\/?$/.exec(url.pathname);
      if (url.origin === location.origin && parts && canonicalBookId(parts[1]) === bookId && chapterId(parts[2])) {
        return url.pathname;
      }
    } catch {}
    return null;
  }

  // Catalog grouping and TOC layout inspired by Gishi1/webnovel-dark-enhanced (MIT).
  function parseCatalog(html, bookId) {
    const catalog = new DOMParser().parseFromString(html, 'text/html');
    const volumes = [];
    for (const volume of catalog.querySelectorAll('.volume-item')) {
      const chapters = [];
      for (const link of volume.querySelectorAll('li a[href]')) {
        const href = chapterPath(link.getAttribute('href'), bookId);
        if (!href) continue;
        const number = link.querySelector('._num')?.textContent.trim() || '';
        const title = (link.getAttribute('title') || link.querySelector('strong')?.textContent)?.trim();
        if (!title) continue;
        const locked = Array.from(link.querySelectorAll('use')).some((use) =>
          /lock/i.test(use.getAttribute('href') || use.getAttribute('xlink:href') || ''));
        chapters.push({ href, number, title, locked });
      }
      if (chapters.length) volumes.push({ title: volume.querySelector('h4')?.textContent.trim() || 'Chapters', chapters });
    }
    return volumes;
  }

  function loadCatalog(bookId) {
    if (catalogs.has(bookId)) return catalogs.get(bookId);
    const key = `storyshelf.catalog.v1.${bookId}`;
    const pending = (async () => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(key));
        if (Array.isArray(saved) && saved.length && saved.every((volume) =>
          typeof volume?.title === 'string' && Array.isArray(volume.chapters) && volume.chapters.length && volume.chapters.every((entry) =>
            typeof entry?.href === 'string' && chapterPath(entry.href, bookId) === entry.href &&
            typeof entry.title === 'string' && typeof entry.number === 'string' && typeof entry.locked === 'boolean'))) return saved;
      } catch {}
      const response = await storage.request(`/book/${bookId}/catalog`, { accept: 'text/html' });
      if (!response.ok) throw new Error('Catalog request failed');
      const volumes = parseCatalog(await response.text(), bookId);
      if (!volumes.length) throw new Error('Catalog has no chapters');
      try { sessionStorage.setItem(key, JSON.stringify(volumes)); } catch {}
      return volumes;
    })().catch((error) => {
      catalogs.delete(bookId);
      throw error;
    });
    catalogs.set(bookId, pending);
    return pending;
  }

  const idFromPath = (path) => /(?:\/|_)(\d+)\/?$/.exec(path)?.[1];

  async function navigate(reader, step) {
    const rel = step < 0 ? 'prev' : 'next';
    for (const link of document.querySelectorAll(`link[rel="${rel}"][href],a[rel="${rel}"][href]`)) {
      const href = chapterPath(link.getAttribute('href'), reader.bookId);
      if (href && idFromPath(href) !== reader.chapter) {
        location.assign(href);
        return;
      }
    }
    try {
      const volumes = await loadCatalog(reader.bookId);
      if (active !== reader) return;
      const chapters = volumes.flatMap((volume) => volume.chapters);
      const index = chapters.findIndex(({ href }) => idFromPath(href) === reader.chapter);
      if (index !== -1 && chapters[index + step]) location.assign(chapters[index + step].href);
    } catch {}
  }

  function onKey(event) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || active.toc?.dialog.open) return;
    const first = event.composedPath?.()[0];
    const target = first?.nodeType === 1 ? first : event.target;
    if (target?.isContentEditable || target?.closest?.('input,textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"],[role="textbox"]')
      || document.querySelector('dialog[open],.cha-modal._on')) return;
    const { key } = event;
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && !event.shiftKey && !event.repeat) {
      event.preventDefault();
      navigate(active, key === 'ArrowLeft' ? -1 : 1);
    } else if (key === '+' || (!event.shiftKey && (key === '=' || key === '-'))) {
      event.preventDefault();
      fontWrite = fontWrite.then(async () => {
        const { readerFontSize } = await storage.getSettings();
        const size = Number(readerFontSize) || 18;
        const next = Math.min(48, Math.max(10, size + (key === '-' ? -1 : 1)));
        if (next !== size) await storage.updateSettings({ readerFontSize: next });
      });
    }
  }

  function buildContents(reader) {
    const dialog = element('dialog', 'ss-surface ss-reader-toc');
    const heading = element('h1', '', 'Contents');
    heading.id = 'storyshelf-reader-toc-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    const close = globalThis.StoryShelfUI.button('Close contents', { iconName: 'close', iconOnly: true });
    close.addEventListener('click', () => dialog.close());
    const header = element('header', 'ss-reader-toc-head');
    const title = element('div');
    title.append(heading);
    const bookTitle = document.querySelector('.cha-hd-mn-text a')?.textContent.trim();
    if (bookTitle) title.append(element('p', 'ss-muted', bookTitle));
    header.append(title, close);
    const input = element('input', 'ss-input');
    input.type = 'search';
    input.placeholder = 'Search chapter titles or numbers';
    input.setAttribute('aria-label', 'Search chapter titles or numbers');
    input.setAttribute('autofocus', '');
    input.autocomplete = 'off';
    input.spellcheck = false;
    const status = element('span', 'ss-muted ss-num ss-reader-toc-status');
    status.setAttribute('role', 'status');
    const field = element('div', 'ss-reader-toc-field');
    field.append(globalThis.StoryShelfUI.icon('search'), input);
    const search = element('div', 'ss-reader-toc-search');
    search.append(field, status);
    const list = element('div', 'ss-reader-toc-list');
    const message = element('p', 'ss-muted ss-reader-toc-message');
    message.setAttribute('role', 'status');
    list.append(message);
    const footer = element('footer', 'ss-reader-toc-foot');
    const full = element('a', '', 'Open full catalog');
    full.setAttribute('href', `/book/${reader.bookId}/catalog`);
    footer.append(full);
    dialog.append(header, search, list, footer);
    document.body.appendChild(dialog);
    const toc = { dialog, input, status, list, message, groups: null, current: null, matches: [] };
    input.addEventListener('input', () => {
      filterContents(toc);
      list.scrollTop = 0;
    });
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Escape' && input.value) {
        // The native search field clears its text instead of dismissing the dialog.
        event.preventDefault();
        dialog.close();
        return;
      }
    });
    dialog.addEventListener('click', (event) => {
      // A click on the backdrop targets the dialog itself, outside its box.
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const { target, key } = event;
      const { matches } = toc;
      if (target === input && key === 'Enter' && matches.length) {
        event.preventDefault();
        location.assign(matches[0].getAttribute('href'));
        return;
      }
      if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
      const index = matches.indexOf(target);
      if (target !== input && index < 0) return;
      const step = key === 'ArrowDown' ? 1 : -1;
      const next = matches[index < 0 ? (step === 1 ? 0 : matches.length - 1) : index + step];
      if (!next) return;
      event.preventDefault();
      next.closest('details').open = true;
      next.focus();
    });
    return toc;
  }

  function countLabel(count, singular, plural = `${singular}s`) {
    return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
  }

  function filterContents({ input, status, groups, current, message, matches }) {
    if (!groups) return;
    const query = input.value.trim().toLowerCase();
    const chapterNumber = /^\d+$/.test(query) ? Number(query) : null;
    const startGroup = current?.closest('details') || groups[0].group;
    matches.length = 0;
    for (const { group, rows } of groups) {
      const before = matches.length;
      for (const { item, link, name, number } of rows) {
        const hidden = chapterNumber === null ? !name.includes(query) : chapterNumber !== number;
        if (!!item.hidden !== hidden) item.hidden = hidden;
        if (!hidden) matches.push(link);
      }
      const shown = matches.length > before;
      if (!!group.hidden === shown) group.hidden = !shown;
      const expanded = query ? shown : group === startGroup;
      if (!!group.open !== expanded) group.open = expanded;
    }
    const count = query ? countLabel(matches.length, 'match', 'matches') : countLabel(matches.length, 'chapter');
    if (status.textContent !== count) status.textContent = count;
    const empty = !matches.length;
    if (!!message.hidden === empty) message.hidden = !empty;
    if (empty && message.textContent !== 'No chapters match. Try a different title or number.') {
      message.textContent = 'No chapters match. Try a different title or number.';
    }
  }

  function renderContents(toc, volumes, chapter) {
    toc.groups = volumes.map(({ title, chapters }) => {
      const group = element('details', 'ss-reader-toc-volume');
      const summary = element('summary');
      summary.append(globalThis.StoryShelfUI.icon('chevron'), element('span', '', title),
        element('span', 'ss-muted ss-num', countLabel(chapters.length, 'chapter')));
      const list = element('ol');
      group.append(summary, list);
      const rows = chapters.map(({ href, number, title, locked }) => {
        const item = element('li');
        const link = element('a');
        link.setAttribute('href', href);
        const name = element('span', 'ss-reader-toc-chapter');
        name.append(element('span', '', title));
        link.append(element('span', 'ss-num ss-muted', number), name);
        if (locked) link.append(element('span', 'ss-badge', 'Locked'));
        if (idFromPath(href) === chapter) {
          link.setAttribute('aria-current', 'page');
          name.append(element('span', 'ss-badge ss-badge--accent', 'Reading'));
          toc.current = link;
        }
        item.appendChild(link);
        list.appendChild(item);
        return { item, link, number: number ? Number(number) : null, name: title.toLowerCase() };
      });
      toc.list.appendChild(group);
      return { group, rows };
    });
  }

  async function openContents(reader) {
    const toc = reader.toc ??= buildContents(reader);
    if (toc.dialog.open) return;
    toc.input.value = '';
    toc.dialog.showModal();
    toc.input.focus();
    if (!toc.groups) {
      toc.message.textContent = 'Loading contents…';
      toc.message.hidden = false;
      try {
        const volumes = await loadCatalog(reader.bookId);
        if (active !== reader || !toc.dialog.open) return;
        if (!toc.groups) renderContents(toc, volumes, reader.chapter);
      } catch {
        if (toc.dialog.open) toc.message.textContent = 'Could not load contents. Close and open it to try again.';
        return;
      }
    }
    filterContents(toc);
    toc.list.scrollTop = 0;
    if (!toc.input.value) toc.current?.scrollIntoView({ block: 'center' });
  }

  function mount(bookId, chapter) {
    const button = globalThis.StoryShelfUI.button('Contents', { iconName: 'list' });
    button.classList.add('ss-reader-contents');
    button.setAttribute('aria-haspopup', 'dialog');
    (document.querySelector('.cha-header .cha-hd-sd') || document.querySelector('.cha-header') || document.body).prepend(button);
    const progress = element('div', 'ss-reader-progress');
    progress.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progress);
    let frame = 0;
    let words;
    const measure = () => {
      frame = 0;
      // WebNovel appends nearby chapters into the same scroll container.
      if (!words?.isConnected) words = document.querySelector(`.cha-words._font_${chapter}`);
      if (!words) return;
      const { top, height } = words.getBoundingClientRect();
      const viewport = document.scrollingElement.clientHeight;
      const total = height - viewport;
      const ratio = total > 0 ? Math.max(0, Math.min(1, -top / total)) : Number(top + height <= viewport);
      const transform = `scaleX(${ratio})`;
      if (progress.style.transform !== transform) progress.style.transform = transform;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    // Capture on window runs before WebNovel's own handler for its side-rail contents button.
    const onNativeContents = (event) => {
      if (!event.target?.closest?.('.cha-tools a.j_catalog')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      openContents(reader);
    };
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule, { passive: true });
    addEventListener('click', onNativeContents, true);
    document.addEventListener('keydown', onKey);
    const reader = { bookId, chapter, schedule, toc: null, unmount() {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      removeEventListener('click', onNativeContents, true);
      document.removeEventListener('keydown', onKey);
      reader.toc?.dialog.close();
      reader.toc?.dialog.remove();
      progress.remove();
      button.remove();
    } };
    button.addEventListener('click', () => {
      button.focus();
      openContents(reader);
    });
    return reader;
  }

  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    const route = runtime?.route;
    const isChapter = route?.kind === 'chapter' && /^\/book\//i.test(location.pathname);
    const bookId = isChapter && canonicalBookId(route.rawBookId);
    const chapter = isChapter && chapterId(route.chapterSegment);
    const canMount = /^\d+$/.test(bookId) && !!chapter;
    root.classList.toggle('ss-reader-justify', isChapter && !!runtime.settings.readerJustify);
    root.classList.toggle('ss-reader-no-comments', isChapter && !!runtime.settings.readerHideComments);
    if (active && (!canMount || active.bookId !== bookId || active.chapter !== chapter)) {
      active.unmount();
      active = null;
    }
    if (canMount) {
      active ??= mount(bookId, chapter);
      active.schedule();
    }
  });
})();
