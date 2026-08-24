(() => {
  'use strict';

  const HOSTS = new Set(['www.webnovel.com', 'm.webnovel.com']);
  const PROFILE_PREFIX = /^(?:profile|u|user|users|member|friends|message|messages|inbox|notification|notifications|history|wallet|settings|account|creation|write|writer|my|me)$/i;
  const NON_CHAPTER_DETAIL = new Set(['catalog', 'reviews', 'comment', 'comments', 'fans', 'stats', 'about']);
  const LIST_PAGES = new Map([
    ['stories', 'stories'],
    ['ranking', 'ranking'],
    ['search', 'search'],
    ['genre', 'genre'],
    ['genres', 'genre'],
    ['tag', 'tags'],
    ['tags', 'tags'],
    ['category', 'category'],
    ['categories', 'category'],
    ['library-list', 'library-list'],
  ]);

  function classify(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return { kind: 'unsupported', runListWork: false };
    }

    if (!/^https?:$/.test(url.protocol) || !HOSTS.has(url.hostname.toLowerCase())) {
      return { kind: 'unsupported', runListWork: false };
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (!segments.length) return { kind: 'home', runListWork: false };

    const first = segments[0];
    if (first.toLowerCase() === 'library') return { kind: 'library', runListWork: false };
    if (PROFILE_PREFIX.test(first)) return { kind: 'profile', runListWork: false };

    if (first.toLowerCase() === 'book') {
      const detail = (segments[2] || '').toLowerCase();
      const isChapter = segments.length >= 3 && !NON_CHAPTER_DETAIL.has(detail);
      return {
        kind: isChapter ? 'chapter' : 'book',
        runListWork: false,
        rawBookId: segments[1] || null,
        chapterSegment: isChapter ? segments[2] : null,
      };
    }

    const page = LIST_PAGES.get(first.toLowerCase());
    if (page) return { kind: 'list', page, runListWork: true };
    return { kind: 'passive', runListWork: false };
  }

  globalThis.WebnovelExtensionRoute = Object.freeze({ classify });
})();
