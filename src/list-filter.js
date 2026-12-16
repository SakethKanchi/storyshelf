(() => {
  'use strict';

  const { compile, normalizeTag, searchable, tagSet } = globalThis.WebnovelFilterRules;
  const { watchCards, authorLink } = globalThis.WebnovelExtensionPageLayouts;
  const { cleanBookTitle } = globalThis.WebnovelBookState;
  const storage = globalThis.WebnovelExtensionStorage;
  const detail = globalThis.StoryShelfBookDetail;
  const STYLE = 'storyshelf-list-filter';
  const TAG_LINK = 'a[href*="/tags/"],a[href*="/tag/"]';
  const metadata = new WeakMap();
  const filtered = new Set();
  const resultListeners = new Set();
  const tagCounts = new Map();
  const containers = new Map();
  let rows = new Set();
  let books = {};
  let suggestions = [];
  let tagsChanged = false;
  let page, path, settings, unwatch, isFiltered, sortMode, pageTag, included, excluded;
  let position = 0;
  let comicCount = 0;
  let query = '';
  let bookRequest = 0;
  let booksReady = false;
  let writes = Promise.resolve();

  function decode(value) {
    try { return decodeURIComponent(value); } catch { return value; }
  }

  function element(tag, classes, text) {
    const node = document.createElement(tag);
    node.className = classes;
    if (text) node.textContent = text;
    return node;
  }

  function number(text, pattern) {
    const raw = pattern.exec(text)?.[1];
    if (!raw) return null;
    const value = Number(raw.replace(/,/g, ''));
    return Number.isFinite(value) ? value : null;
  }

  const chapterLabel = /^\s*([\d,]+)\s+chapters?\s*$/i;
  const compact = (tag) => tag.replaceAll(' ', '');

  function cycleTag(key) {
    writes = writes.then(async () => {
      const current = await storage.getSettings();
      const include = tagSet(current.includedTags);
      const exclude = tagSet(current.excludedTags);
      const alias = compact(key);
      let removingExclude = false, removingInclude = false;
      for (const tag of exclude) if (compact(tag) === alias) removingExclude = exclude.delete(tag);
      for (const tag of include) if (compact(tag) === alias) removingInclude = include.delete(tag);
      if (removingExclude) include.add(key);
      else if (!removingInclude) exclude.add(key);
      await storage.updateSettings({ includedTags: [...include], excludedTags: [...exclude] });
    });
  }

  function readMeta({ card, id, comic }) {
    const text = card.textContent.replace(/\s+/g, ' ');
    const titleNode = card.querySelector('h1,h2,h3,[class*="title"]');
    const rankStats = page === 'ranking' ? [...card.querySelectorAll('.f1 > p')].at(-1) : null;
    const link = authorLink(card);
    const authorName = (link || card.querySelector('[data-author],address,[class*="author"]')
      || rankStats?.querySelector('strong.c_l'))?.textContent.trim() || card.getAttribute('data-author') || '';
    const authorId = /\/profile\/([^/?#]+)/.exec(link?.getAttribute('href'))?.[1] || '';
    const description = card.querySelector('[itemprop="description"],[class*="synopsis"],[class*="description"],p.ells,p.g_ells')?.textContent.trim() || '';
    let nativeCount, chapters;
    for (const node of card.querySelectorAll('span,small,[data-chapters]')) {
      const label = node.textContent;
      const exact = number(label, chapterLabel);
      if (exact != null) { nativeCount = node; chapters = exact; break; }
      chapters ??= number(label, /\b(?:total\s+chapters?|chapter\s+count)\s*[:#]?\s*([\d,]+)/i)
        ?? number(label, /\b([\d,]+)\s+chapters?\b/i);
    }
    const countHost = nativeCount?.parentElement.tagName === 'STRONG' ? nativeCount.parentElement : null;
    const chapterBadge = element('span', 'ss-badge ss-num ss-chapter-count');
    const labels = new Set();
    const tagLinks = new Map();
    if (!comic) for (const node of card.querySelectorAll(`${TAG_LINK},[class*="tag"] a,[class*="tag"],a[href*="/stories/"],a[href*="category"],a[href*="genre"]`)) {
      const href = node.getAttribute('href');
      if (href?.includes('/book/') || (node.tagName !== 'A' && node.querySelector('a'))) continue;
      const slug = href && /\/tags?\/([^/?#]+)/i.exec(href)?.[1];
      const label = node.textContent.replace(/^\s*#\s*/, '').trim();
      if (label) labels.add(label);
      if (slug) {
        const value = decode(slug);
        labels.add(value.replace(/-novel$/i, ''));
        const key = normalizeTag(value);
        if (key) tagLinks.set(node, { key, alias: compact(key), label: label || key });
      }
    }
    if (!comic && !labels.size) for (const [, tag] of text.matchAll(/#\s*([a-z0-9][a-z0-9_./-]*)/gi)) labels.add(tag);
    const title = cleanBookTitle(titleNode?.textContent);
    const searchText = `${title} ${authorName} ${description}`.replace(/\s+/g, ' ').toLowerCase();
    const meta = {
      id, comic, title, authorId, authorName, description, searchText, chapterBadge, countHost, tagLinks,
      searchBase: searchText,
      terms: comic ? null : labels.size ? Array.from(labels, searchable) : [searchable(text)],
      tags: tagSet([...labels]),
      rating: number(card.querySelector('.g_star_num small,.df.aic strong:first-child .vam')?.textContent || '', /^\s*([0-5](?:\.\d+)?)\s*$/)
        ?? number(text, /(?:rating|score)\s*[:\-]?\s*([0-5](?:\.\d+)?)/i),
      markupChapters: number(card.getAttribute('data-chapters') || '', /^([\d,]+)$/) ?? chapters ?? null,
      stones: number(text, /(?:power\s+stones?|stones?)\s*[:#]?\s*([\d,]+)/i)
        ?? number(text, /\b([\d,]+)\s+(?:power\s+)?stones?\b/i)
        ?? number(rankStats?.querySelector('strong')?.textContent || '', /^\s*([\d,]+)\s*$/),
      sortIndex: position++,
      parent: card.parentElement,
    };
    metadata.set(card, meta);
    if (countHost) {
      countHost.dataset.ssNativeCount = '';
      countHost.parentElement.insertBefore(chapterBadge, countHost);
    } else {
      const stars = card.querySelector('.g_star_num');
      // Beside the rating (not inside it), so the star and score stay on one line.
      if (stars) stars.after(chapterBadge);
      else (rankStats || titleNode?.parentElement || card).appendChild(chapterBadge);
    }
    for (const [node, tag] of tagLinks) {
      const pair = element('span', 'ss-tag-pair');
      const chip = element('button', 'ss-chip', tag.label);
      chip.type = 'button';
      chip.title = 'Click to hide this tag, again to require it, again to clear';
      chip.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        cycleTag(tag.key);
      });
      pair.append(chip);
      node.parentElement.insertBefore(pair, node);
      node.dataset.ssNativeTag = '';
      tag.pair = pair;
      tag.chip = chip;
    }
    card.dataset.ssCard = page;
    if (meta.parent !== document.body) {
      const count = containers.get(meta.parent) || 0;
      if (!count) meta.parent.dataset.ssList = page;
      containers.set(meta.parent, count + 1);
    }
    return meta;
  }

  function unmount({ card }) {
    const meta = metadata.get(card);
    if (!meta) return;
    observer?.unobserve(card);
    metadata.delete(card);
    filtered.delete(card);
    delete card.dataset.ssCard;
    if (card.dataset.ssFiltered) delete card.dataset.ssFiltered;
    meta.filteredBadge?.remove();
    meta.chapterBadge.remove();
    if (meta.countHost) delete meta.countHost.dataset.ssNativeCount;
    for (const [link, tag] of meta.tagLinks) {
      delete link.dataset.ssNativeTag;
      tag.pair.remove();
    }
    const count = containers.get(meta.parent);
    if (count === 1) {
      delete meta.parent.dataset.ssList;
      containers.delete(meta.parent);
    } else if (count) containers.set(meta.parent, count - 1);
    if (meta.comic) comicCount--;
    else countTags(meta, -1);
  }

  function setFiltered(card, meta, mode) {
    if (card.dataset.ssFiltered === mode) return;
    if (mode) {
      card.dataset.ssFiltered = mode;
      filtered.add(card);
    } else {
      delete card.dataset.ssFiltered;
      filtered.delete(card);
    }
    if (mode === 'dim') {
      meta.filteredBadge = element('span', 'ss-badge ss-filtered-badge', 'Filtered');
      meta.chapterBadge.parentElement.insertBefore(meta.filteredBadge, meta.chapterBadge.nextElementSibling);
    } else {
      meta.filteredBadge?.remove();
      meta.filteredBadge = null;
    }
  }

  function paintTags(meta) {
    for (const { chip, alias, label } of meta.tagLinks.values()) {
      const state = excluded.has(alias) ? 'exclude' : included.has(alias) ? 'include' : 'off';
      if (chip.dataset.state === state) continue;
      chip.dataset.state = state;
      chip.setAttribute('aria-pressed', state === 'off' ? 'false' : state === 'include' ? 'true' : 'mixed');
      const action = state === 'off' ? 'exclude tag' : state === 'exclude' ? 'excluded; include tag' : 'included; clear tag rule';
      chip.setAttribute('aria-label', `${label}: ${action}`);
      chip.title = `${label}: ${action}`;
    }
  }

  function wantsDetail(meta, card) {
    return booksReady && settings?.filtersEnabled !== false && meta.inView && !card.dataset.ssFiltered && card.isConnected
      && !meta.fetchFailed && (meta.markupChapters == null || (!meta.authorName && settings.blockedAuthors?.length)
        || (query && (!meta.authorName || !meta.description) && !meta.searchBase.includes(query)));
  }

  function fetchVisible(card, meta) {
    if (!detail || meta.comic || meta.requesting || detail.get(meta.id) || !wantsDetail(meta, card)) return;
    meta.requesting = true;
    detail.request(meta.id, () => metadata.get(card) === meta && wantsDetail(meta, card)).then((result) => {
      if (metadata.get(card) !== meta) return;
      meta.requesting = false;
      if (result === undefined) return;
      meta.fetchFailed = result === null;
      apply(card, meta);
      sortCards();
      publishResults();
    });
  }

  const observer = detail && typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      const meta = metadata.get(target);
      if (!meta) continue;
      meta.inView = isIntersecting && intersectionRatio > 0;
      if (meta.inView) fetchVisible(target, meta);
    }
  }) : null;

  function apply(card, meta) {
    const info = meta.comic ? null : detail?.get(meta.id);
    const saved = books[meta.id];
    meta.chapters = meta.markupChapters ?? info?.chapters ?? saved?.totalChapters ?? null;
    if (info !== meta.detail) {
      meta.detail = info;
      const moreText = `${meta.authorName ? '' : info?.authorName || ''} ${meta.description ? '' : info?.description || ''}`;
      meta.searchText = `${meta.searchBase} ${moreText.replace(/\s+/g, ' ').trim().toLowerCase()}`.trim();
    }
    paintTags(meta);
    const chapterText = meta.chapters == null ? 'Chapters unavailable' : `${meta.chapters.toLocaleString()} ${meta.chapters === 1 ? 'chapter' : 'chapters'}`;
    if (meta.chapterBadge.textContent !== chapterText) meta.chapterBadge.textContent = chapterText;
    if (meta.comic && meta.chapterBadge.hasAttribute('hidden') !== (meta.chapters == null)) {
      if (meta.chapters == null) meta.chapterBadge.setAttribute('hidden', '');
      else meta.chapterBadge.removeAttribute('hidden');
    }
    const author = meta.authorName || meta.authorId ? meta : info;
    const rules = author === meta || !author ? meta : { ...meta, authorId: author.authorId, authorName: author.authorName };
    // Unknown counts must remain visible until a request can resolve the chapter rule.
    const pending = !meta.comic && observer && /^\d+$/.test(meta.id) && !info && !meta.fetchFailed;
    const hidden = isFiltered(rules, card.dataset.webnovelBlocked === 'true' || saved?.mark === 'block',
      card.dataset.webnovelInLibrary === 'true' || saved?.inLibrary, pending && meta.markupChapters == null,
      pending && !!query && (!meta.authorName || !meta.description));
    setFiltered(card, meta, hidden ? settings.filterMode === 'dim' ? 'dim' : 'hide' : undefined);
    fetchVisible(card, meta);
  }

  function sortCards(restoreSiteOrder = false) {
    if (!sortMode && !restoreSiteOrder) return;
    const groups = new Map();
    for (const { card } of rows) {
      const parent = card.parentElement;
      if (!parent) continue;
      let group = groups.get(parent);
      if (!group) groups.set(parent, group = new Set());
      group.add(card);
    }
    const key = sortMode === 'chaptersAsc' ? 'chapters' : sortMode;
    const direction = sortMode === 'chaptersAsc' ? 1 : -1;
    for (const [parent, group] of groups) {
      if (group.size < 2) continue;
      const current = Array.from(parent.children).filter((node) => group.has(node));
      const compare = (left, right) => {
        const a = metadata.get(left);
        const b = metadata.get(right);
        if (!sortMode) return a.sortIndex - b.sortIndex;
        if (key === 'title') return a.title.localeCompare(b.title);
        return a[key] == null ? Number(b[key] != null) : b[key] == null ? -1 : direction * (a[key] - b[key]);
      };
      if (current.every((node, i) => !i || compare(current[i - 1], node) <= 0)) continue;
      let next = current[0];
      for (const node of current.sort(compare)) {
        if (node === next) {
          do { next = next.nextElementSibling; } while (next && !group.has(next));
        } else if (parent.moveBefore) parent.moveBefore(node, next);
        else parent.insertBefore(node, next);
      }
    }
  }

  function countTags(meta, delta) {
    for (const tag of meta.tags) {
      const previous = tagCounts.get(tag) || 0;
      const next = previous + delta;
      if (next) tagCounts.set(tag, next);
      else tagCounts.delete(tag);
      if (!previous || !next) tagsChanged = true;
    }
  }

  function publishResults() {
    if (!resultListeners.size) return;
    if (tagsChanged) {
      const next = [...tagCounts.keys()].sort((a, b) => a.localeCompare(b));
      if (next.length !== suggestions.length || next.some((tag, index) => tag !== suggestions[index])) suggestions = next;
      tagsChanged = false;
    }
    const results = { visible: rows.size - filtered.size, total: rows.size, tags: suggestions, supportsTags: rows.size > comicCount };
    for (const listener of resultListeners) listener(results);
  }

  function applyCards(nextRows, added, removed) {
    rows = nextRows;
    for (const row of removed) unmount(row);
    for (const row of added) {
      const meta = readMeta(row);
      apply(row.card, meta);
      if (meta.comic) comicCount++;
      else {
        if (meta.markupChapters == null || !meta.authorName || !meta.description) observer?.observe(row.card);
        countTags(meta, 1);
      }
    }
    sortCards();
    if (removed.length || added.length || added === nextRows) publishResults();
  }

  function refresh(restoreSiteOrder) {
    for (const { card } of rows) apply(card, metadata.get(card));
    sortCards(restoreSiteOrder);
    publishResults();
  }

  globalThis.WebnovelExtensionListFilter = {
    onResults(listener) {
      resultListeners.add(listener);
      publishResults();
      return () => resultListeners.delete(listener);
    },
    resultsAnchor() {
      let largest, amount = 0;
      for (const [parent, count] of containers) {
        if (count > amount && parent.isConnected) { largest = parent; amount = count; }
      }
      return largest || rows.values().next().value?.card;
    },
    setQuery(value) {
      const next = value.trim().replace(/\s+/g, ' ').toLowerCase();
      if (query === next) return;
      query = next;
      if (!unwatch) return;
      isFiltered = compile(settings, pageTag, query);
      refresh();
    },
  };

  async function reloadBooks() {
    const request = ++bookRequest;
    const next = await storage.getBooks();
    if (request !== bookRequest) return;
    books = next;
    booksReady = true;
    refresh();
  }

  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    const nextPage = runtime?.route.kind === 'list' ? runtime.route.page : null;
    const nextPath = nextPage ? location.pathname : null;
    if (page !== nextPage && unwatch) {
      unwatch();
      unwatch = null;
      for (const row of rows) unmount(row);
      rows = new Set();
      position = 0;
      bookRequest++;
      books = {};
      booksReady = false;
    }
    if (path !== nextPath) query = '';
    page = nextPage;
    path = nextPath;
    if (!page) {
      document.getElementById(STYLE)?.remove();
      return;
    }
    settings = runtime.settings;
    const tag = ['tags', 'genre', 'category'].includes(page) ? location.pathname.split('/').filter(Boolean)[1] : '';
    pageTag = tag ? decode(tag).replace(/[-_]+/g, ' ') : '';
    isFiltered = compile(settings, pageTag, query);
    included = new Set([...tagSet(settings.includedTags)].map(compact));
    excluded = new Set([...tagSet(settings.excludedTags)].map(compact));
    const oldMode = sortMode;
    sortMode = ['title', 'rating', 'chapters', 'chaptersAsc', 'stones'].includes(settings.sortMode) ? settings.sortMode : '';
    if (unwatch) { refresh(oldMode !== sortMode); return; }
    globalThis.WebnovelExtensionAddStyle(STYLE, `
      [data-ss-filtered="hide"], [data-ss-native-tag], [data-ss-native-count] { display:none !important; }
      [data-ss-filtered="dim"] img { opacity:.52; }
      [data-ss-card][data-ss-filtered="dim"] { background:var(--ss-surface-2); }
      .ss-filtered-badge { margin-inline-start:4px; white-space:nowrap; vertical-align:middle; color:var(--ss-danger-text); }
      .ss-chapter-count { vertical-align:middle; white-space:nowrap; }
      .ss-chapter-count[hidden] { display:none; }
      [data-ss-card] .df:has(> .ss-chapter-count), .j_rank_wrapper > [data-ss-card] .f1 > p:has(> strong) {
        display:flex; flex-wrap:wrap; align-items:center; gap:4px; }
      [data-ss-card] .df:has(> .ss-chapter-count) > :is(strong,.j_add_to_library) { flex:none; white-space:nowrap; margin-inline:0; }
      [data-ss-card] .df:has(> .ss-chapter-count) > .ss-chapter-count { padding-inline:4px; }
      .j_rank_wrapper > [data-ss-card] > .ml8:has(> .j_add_to_library) { display:flex; align-items:center; align-self:flex-start;
        gap:8px; padding-block-start:4px; flex:none; }
      .j_rank_wrapper > [data-ss-card] > .ml8 > .bt { display:inline-flex; align-items:center; box-sizing:border-box;
        height:32px; margin-inline:0; }
      [data-ss-card] .df:has(> .ss-chapter-count) > .j_add_to_library,
      .j_rank_wrapper > [data-ss-card] > .ml8 > .j_add_to_library { display:inline-flex; align-items:center; gap:4px;
        box-sizing:border-box; height:32px; margin-inline-start:auto; padding-inline:4px;
        border:1px solid var(--ss-border-strong); border-radius:999px; }
      [data-ss-card] .j_add_to_library svg path { fill:currentColor; }
      :is(p,div):has(> .ss-tag-pair) { box-sizing:border-box; height:auto; max-height:60px; display:flex; flex-wrap:wrap;
        align-content:start; align-items:center; gap:4px; overflow:clip; padding:4px; }
      :is(p,div):has(> .ss-tag-pair):focus-within { max-height:none; }
      :is(p,div):has(> .ss-tag-pair) > a:not([data-ss-native-tag]) { flex:none; }
      [data-ss-card] .ss-tag-pair { display:inline-flex; flex:none; align-items:center; white-space:nowrap; overflow:visible;
        height:24px; max-width:none; padding:0; margin:0; border:0; background:transparent; }
      .ss-tag-pair .ss-chip:not([data-state="include"],[data-state="exclude"]) { color:var(--ss-brand); }
      html:not(.ss-grid) [data-ss-card="stories"]:has(.ss-tag-pair) > div[style*="height"] { min-height:136px; height:auto !important; }
    `);
    unwatch = watchCards(page, applyCards);
    if (detail) detail.ready().then(() => { if (unwatch) refresh(); });
    reloadBooks();
  });

  document.addEventListener('webnovel-extension-books-changed', () => { if (unwatch) reloadBooks(); });
})();
