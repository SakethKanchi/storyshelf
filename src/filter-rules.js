(() => {
  'use strict';

  function searchable(text) {
    const lower = text.toLowerCase();
    return [lower, lower.replace(/[\s_./-]+/g, '')];
  }

  function normalizeTag(value) {
    return String(value || '').trim().toLowerCase().replace(/^#\s*/, '')
      .replace(/-novel$/, '').replace(/[_./-]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function keywords(values = []) {
    if (!Array.isArray(values)) return [];
    return values.flatMap((value) => {
      const tag = normalizeTag(value);
      if (!tag) return [];
      const word = new RegExp(`\\b${tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      const compact = tag.replace(/\s/g, '');
      return [([text, flat]) => word.test(text) || (compact.length >= 4 && flat.includes(compact))];
    });
  }

  function tagSet(value) {
    return new Set(Array.isArray(value) ? value.map(normalizeTag).filter(Boolean) : []);
  }

  function authorKey(value) {
    return typeof value === 'string' ? value.replace(/^(?:by\s+|author\s*:\s*)/i, '').trim().toLowerCase() : '';
  }

  function matchesAuthor(blocked, { authorId, authorName }) {
    if (!Array.isArray(blocked) || !blocked.length) return false;
    const name = authorKey(authorName);
    return blocked.some((author) => !!(authorId && String(author?.id) === authorId)
      || !!(name && authorKey(author?.name) === name));
  }

  function compile(settings, pageTag, query = '') {
    if (settings.enabled === false || settings.filtersEnabled === false) return () => false;
    const context = searchable(pageTag);
    const excluded = keywords(settings.excludedTags);
    const excludedPage = excluded.some((match) => match(context));
    const included = keywords(settings.includedTags).filter((match) => !match(context));
    const minRating = Number(settings.minRating) || 0;
    const minChapters = Number(settings.minChapters) || 0;
    const minStones = Number(settings.minStones) || 0;
    const keepUnknown = settings.showUnrated !== false;
    const below = (actual, min) => min > 0 && (actual == null ? !keepUnknown : actual < min);

    return (meta, blocked, inLibrary, pendingChapters, pendingSearch) =>
      (blocked && settings.showBlocked !== true)
      || (inLibrary && settings.hideLibraryBooks === true)
      || matchesAuthor(settings.blockedAuthors, meta)
      || (query && !pendingSearch && !meta.searchText.includes(query))
      || below(meta.rating, minRating) || (!pendingChapters && below(meta.chapters, minChapters)) || below(meta.stones, minStones)
      || (meta.terms != null && (excludedPage || excluded.some((match) => meta.terms.some(match))
        || included.some((match) => !meta.terms.some(match))));
  }

  globalThis.WebnovelFilterRules = { compile, normalizeTag, searchable, tagSet, matchesAuthor };
})();
