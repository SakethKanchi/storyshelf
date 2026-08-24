(() => {
  'use strict';

  const layouts = {
    stories: {
      page: 'stories',
      cardSelectors: ['.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'section.g_hr', 'section.df.g_hr', 'li._thumb_hover', 'li.fl', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
    tags: {
      page: 'tags',
      cardSelectors: ['.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'li._thumb_hover', 'li.fl', '[class*="story-item"]', '[class*="book-item"]', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
    ranking: {
      page: 'ranking',
      cardSelectors: ['section.g_hr', '.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'li._thumb_hover', 'li.fl', '[class*="ranking"] [class*="book"]', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
    search: {
      page: 'search',
      cardSelectors: ['.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'li._thumb_hover', 'li.fl', '[class*="search"] [class*="book"]', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
    genre: {
      page: 'genre',
      cardSelectors: ['.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'li._thumb_hover', 'li.fl', '[class*="genre"] [class*="book"]', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
    category: {
      page: 'category',
      cardSelectors: ['.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'li._thumb_hover', 'li.fl', '[class*="category"] [class*="book"]', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
    'library-list': {
      page: 'library-list',
      cardSelectors: ['ul.lib-books > li', '.g_book_item', '.g_col', '[data-report-dt="cbid"]', 'li._thumb_hover', 'li.fl', 'li[class*="g_col"]', '[class*="shelf"] li'],
    },
  };

  Object.values(layouts).forEach((layout) => {
    layout.cardSelectors = Object.freeze(layout.cardSelectors);
    Object.freeze(layout);
  });

  function forRoute(route) {
    return route && route.kind === 'list' ? layouts[route.page] || null : null;
  }

  globalThis.WebnovelExtensionPageLayouts = Object.freeze({ forRoute });
})();
