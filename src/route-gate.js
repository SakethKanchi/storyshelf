(() => {
  'use strict';

  const HOSTS = new Set(['www.webnovel.com', 'm.webnovel.com']);
  const PROFILE_PREFIX = /^(?:profile|u|users?|member|friends|messages?|inbox|notifications?|history|wallet|settings|account|creation|writer?|my|me)$/;
  const NON_CHAPTER_DETAIL = new Set(['catalog', 'reviews', 'comment', 'comments', 'fans', 'stats', 'about']);
  const LIST_PAGES = new Set(['stories', 'ranking', 'search', 'genre', 'tags', 'category', 'library-list']);
  const LIST_ALIASES = new Map([['genres', 'genre'], ['tag', 'tags'], ['categories', 'category']]);

  function classify(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return { kind: 'unsupported' };
    }
    if (!/^https?:$/.test(url.protocol) || !HOSTS.has(url.hostname)) return { kind: 'unsupported' };

    const [section, rawBookId = null, detail] = url.pathname.split('/').filter(Boolean);
    if (!section) return { kind: 'home' };

    const first = section.toLowerCase();
    if (first === 'library') return { kind: 'library' };
    if (PROFILE_PREFIX.test(first)) return { kind: 'profile' };
    if (first === 'book' || (first === 'comic' && rawBookId)) {
      const chapterSegment = detail && !NON_CHAPTER_DETAIL.has(detail.toLowerCase()) ? detail : null;
      return { kind: chapterSegment ? 'chapter' : 'book', rawBookId, chapterSegment };
    }

    const page = LIST_ALIASES.get(first) || first;
    return LIST_PAGES.has(page) ? { kind: 'list', page } : { kind: 'passive' };
  }

  globalThis.WebnovelExtensionRoute = Object.freeze({ classify });
})();
