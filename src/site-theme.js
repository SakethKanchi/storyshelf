(() => {
  'use strict';

  const grid = 'html.ss-grid :is(ul[data-ss-list="stories"],ul[data-ss-list="tags"],.j_result_wrap[data-ss-list="search"])';

  globalThis.WebnovelExtensionAddStyle('storyshelf-site-theme', `
html.ss-dark {
  --c_l:var(--ss-text);--c_l_d:var(--ss-text);--c_dark:var(--ss-text);
  --c_m:var(--ss-text-2);--c_m_d:var(--ss-text-2);--c_s:var(--ss-text-2);
  --c_xs:var(--ss-text-2);--c_xs_d:var(--ss-text-2);
  --c_border:var(--ss-border);--c_border_light:var(--ss-border);--c_border_dark:var(--ss-border);
  --c_primary:var(--ss-accent);--c_primary_dk:var(--ss-accent);--c_primary_i:var(--ss-accent-soft);
  --c_secondary:var(--ss-brand);--c_negative:var(--ss-danger);
  --bc_dark:var(--ss-surface-2);--bc_dark_primary:var(--ss-surface);--bc_darker:var(--ss-bg);
  --bc_gray:var(--ss-surface-2);--bc_gray_i:var(--ss-surface-2);--bc_gray_light:var(--ss-surface-2);
  --bc_gray_hover:var(--ss-border-strong);--bc_gray_light_hover:var(--ss-border-strong);
  --bc_disabled:var(--ss-border);--bc_hover:var(--ss-border);--bc_hover_light:var(--ss-accent-soft);
  --bc_ph:var(--ss-surface-2);--bc_ph_light:var(--ss-bg);--bc_primary:var(--ss-accent-soft);
  --bc_primary_i:var(--ss-accent-soft);--bc_primary_light:var(--ss-surface-2);
  --bc_primary_lighter:var(--ss-surface-2);--bc_surface_lighter:var(--ss-surface-2);
}
:where(html.ss-dark),:where(html.ss-dark) body {background-color:var(--ss-bg)!important;color:var(--ss-text)}
html.ss-dark :is(.g_header,.g_footer,.g_sub_hd,.g_wrap.bc_fff,.bc_light_default,.bc_fff,.m-banner,.m-7007-tag,
  .det-hd,.det-info,.det-tab-nav,.g_mod,.g_mod_error,.cha-modal-wrap,.g_drop_bd,.g_browse_panel,
  .ui-select-datalist,.g_search_modal,.m-comment-spoiler,.m-switch label,.bt._secondary,.j_para_comment_wrap:not(.m-comment),.m-multiple-sel-panel,.g_mod_chat_bd) {
  background-color:var(--ss-surface)!important;border-color:var(--ss-border)!important;color:var(--ss-text);
}
:where(html.ss-dark) :where(.cha-page,.cha-header,.cha-modal,.cha-tit,.cha-content,.cha-words p) {
  background-color:var(--ss-surface)!important;border-color:var(--ss-border)!important;color:var(--ss-text)!important;
}
:where(html.ss-dark) :where(.cha-tit,.cha-content,.cha-words p) {background-color:transparent!important}
html.ss-dark .cha-paragraph:is(:hover,._show_tip) {background-color:var(--ss-surface-2)!important}
html.ss-dark .content-list > li {background-color:transparent!important}
html.ss-dark .content-list > li:hover {background-color:var(--ss-surface-2)!important}
html.ss-dark #modalCatalog .cha-modal-hd {box-shadow:none!important;border-bottom:1px solid var(--ss-border)}
html.ss-dark .g_mod_wrap:not(.g_mod_img) {background-color:rgb(0 0 0 / .6)!important}
/* The comment image viewer is a full-screen .g_mod_wrap; WebNovel paints it solid white, so it stays solid here too. */
html.ss-dark .g_mod_wrap.g_mod_img {background-color:var(--ss-bg)!important}
html.ss-dark .g_mod_img ._close {background-color:var(--ss-surface-2);color:var(--ss-text)}
html.ss-dark .g_mod_img ._close:hover {background-color:var(--ss-chip-hover)}
/* Emoji and GIF pickers are body-level drops with a white arrow drawn by border-top-color. */
html.ss-dark :is(.cus_gif_container,.cus_emoji_wrap) {background-color:var(--ss-surface);border:1px solid var(--ss-border);border-radius:var(--ss-r-lg);box-shadow:var(--ss-shadow);color:var(--ss-text)}
html.ss-dark :is(.cus_gif_container,.cus_emoji_wrap)::before {border-top-color:var(--ss-surface)}
/* WebNovel puts the search icon at z-index:-1, which hides it behind the dark panel; lift it over the transparent input. */
html.ss-dark .cus_gif_wrap input {background-color:transparent!important;border-color:var(--ss-border-strong)}
html.ss-dark .cus_gif_wrap .search_icon {z-index:1;color:var(--ss-text-2);pointer-events:none}
html.ss-dark .cus_gif_wrap .gif_item {background-color:var(--ss-surface-2)}
/* The cover label fills with the light dark-theme primary, so WebNovel's white text needs the dark ink. */
html.ss-dark .det-info ._sd .g_thumb > strong {color:var(--ss-accent-ink)!important}
html.ss-dark .bt._gray {background-color:color-mix(in srgb,var(--ss-text) 12%,transparent)!important;color:var(--ss-text)!important}
html.ss-dark .good > .bt {background-color:color-mix(in srgb,var(--ss-brand) 18%,transparent)!important;color:var(--ss-brand)!important}
html.ss-dark .good > input:checked + .bt {background-color:var(--ss-brand)!important;color:var(--ss-rib-ink)!important}
html.ss-dark :is(.fans-list,.gift-bar,.power-bar,.rev-score) {border:0!important;border-radius:var(--ss-r-lg)!important;background-color:var(--ss-surface)!important}
html.ss-dark .fans-list * {border-color:transparent!important}
html.ss-dark :is(.g_search_header,.g_search_panel) {background-color:var(--ss-surface)!important}
html.ss-dark .g_search_panel {border-radius:0 0 var(--ss-r-lg) var(--ss-r-lg)}
html.ss-dark .g_search_panel li > a:hover {background-color:var(--ss-surface-2)!important;border-radius:var(--ss-r-sm)}
html.ss-dark .g_tab_panel .m-comment {box-sizing:border-box;margin-bottom:12px!important;padding:16px!important;border-radius:var(--ss-r-lg);background-color:var(--ss-surface)!important}
html.ss-dark .g_tab_panel .m-comment:hover {background-color:var(--ss-surface-2)!important}
html.ss-dark .g_tab_panel .m-comment img {border-radius:var(--ss-r-sm)}
html.ss-dark .m-tags .m-tag {background-color:var(--ss-surface-2)!important;border-radius:999px}
html.ss-dark .m-tags .m-tag :is(a,label) {color:var(--ss-text-2)!important}
html.ss-dark .m-tags .m-tag:hover :is(a,label) {color:var(--ss-text)!important}
html.ss-dark .g_mod_wrap > .g_mod {border-radius:var(--ss-r-lg);overflow:hidden}
html.ss-dark .g_mod_wrap > .g_mod::before {content:none!important}
html.ss-dark :is(.g_mod_hd,.g_mod_chat_book h3) {color:var(--ss-text)!important}
html.ss-dark .g_mod_chat_book {background-color:transparent!important}
html.ss-dark .g_mod_chat_book ._outline {background-color:var(--ss-surface-2);border-color:var(--ss-border)!important}
html.ss-dark .rich_modal .rich_editor {box-sizing:border-box;padding:12px;border:1px solid var(--ss-border-strong);border-radius:var(--ss-r-md)}
html.ss-dark .rich_modal .rich_editor:focus {border-color:var(--ss-accent);outline:none}
html.ss-dark .rich_modal .btn_rich_modal {background-color:transparent!important;color:var(--ss-text-2)}
html.ss-dark :is(.theme-set-font strong,.theme-set-upDown) {
  background-color:var(--ss-surface-2)!important;border-color:var(--ss-border-strong)!important;color:var(--ss-text)!important;border-radius:var(--ss-r-sm);
}
html.ss-dark .theme-set-font input:checked + strong {border-color:var(--ss-accent)!important;color:var(--ss-accent-text)!important}
html.ss-dark .theme-set-upDown :is(i,input) {background-color:transparent!important;color:var(--ss-text)!important}
html.ss-dark .g_sub_hd :is(h1,h2,._tab > a:is(._on,:hover)) {color:var(--ss-text)!important}
html.ss-dark :is(.c_000,.c_666,.c_999,.lst-nav a,.g_hd_link,.cha-lst a,.g_drop_item) {color:var(--ss-text)}
html.ss-dark :is(.det-hd-detail > *, .det-hd-detail span,.det-tab-nav a span) {color:var(--ss-text)!important}
html.ss-dark .det-tab-nav a._on span {color:var(--ss-accent)!important}
html.ss-dark .lst-nav :is(._on,:hover),html.ss-dark a.c_s:hover {color:var(--ss-accent)}
html.ss-dark :is(.para-comment,.para-comment_num) {background-color:var(--ss-surface-2);color:var(--ss-text-2)}
html.ss-dark :is(a[href*="/tags/"],.g_tags > a):not([class*="ss-"]),html.ss-dark .m-7007-tag {color:var(--ss-brand)}
html.ss-dark :is(input:not([type=checkbox],[type=radio],[type=range]),textarea,select,[contenteditable=true]):not(.ss-input,.ss-switch) {
  background-color:var(--ss-surface-2);border-color:var(--ss-border-strong);color:var(--ss-text);
}
html.ss-dark :is(input,textarea):not(.ss-input)::placeholder {color:var(--ss-text-2)}
html.ss-dark :is(.g_thumb_bg,.g_thumb) {background-color:var(--ss-surface-2)}
html.ss-dark :is(a,button,input,textarea,select):focus-visible {outline:2px solid var(--ss-accent);outline-offset:2px}

html.ss-cleanup :is(#didomi-host,.didomi-consent-popup,#didomi-notice,.didomi-host,#downAppModWrap,#downAppMod,.j_getApp,
  .m_down_app_wrap,.m_down_app_mask,#chargeGetMoreModal,.g_charge-get-more-mod,.chapter-pop-tip,.j_para_comment_tip,
  [id^="googleads-"]:not(:has(iframe)),[id^="google-ads-"]:not(:has(iframe)),.adsbygoogle[data-ad-status="unfilled"],.adsbygoogle:empty) {
  display:none!important;
}
html.ss-cleanup:is(.didomi-popup-open,.didomi-no-scroll),html.ss-cleanup body:is(.didomi-popup-open,.didomi-no-scroll) {
  overflow:visible!important;
}
html.ss-wide :is(.g_wrap,.g_row) {width:min(90vw,1800px)!important;max-width:min(90vw,1800px)!important;margin-inline:auto;box-sizing:border-box}

${grid} {
  display:grid!important;grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr));gap:16px;
  width:100%!important;max-width:1160px!important;margin-inline:auto!important;box-sizing:border-box;
}
html.ss-grid .j_bookList {max-width:100vw}
html.ss-grid .j_bookList > :is(ul[data-ss-list="tags"],.ss-filterbar) {
  width:min(100% - 32px,1160px)!important;margin-inline:auto;
}
html.ss-grid .j_bookList > ul[data-ss-list="tags"] {padding-inline:0}
${[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `html[data-ss-cols="${n}"]{--ss-cols:${n}}html[data-ss-lib-cols="${n}"]{--ss-lib-cols:${n}}`).join('')}
@media (min-width:641px) {${grid.replace('html.ss-grid', 'html.ss-grid[data-ss-cols]')} {grid-template-columns:repeat(var(--ss-cols),minmax(0,1fr))}}
/* Cards stretch to the row height and keep rating, chapters and Add on the bottom edge at any column count. */
${grid} > [data-ss-card] {container-type:inline-size;display:flex;flex-direction:column}
${grid} > [data-ss-card] > .pr {flex:1;display:flex;flex-direction:column}
${grid} > [data-ss-card] > .pr > p.df {margin-top:auto;align-content:flex-end}
@container (max-width:200px) {
  ${grid} [data-ss-card] .df > .j_add_to_library {width:32px;justify-content:center;padding:0!important}
  ${grid} [data-ss-card] .df > .j_add_to_library > span {display:none!important}
}
${grid}::before,${grid}::after {content:none}
/* Ranking keeps its numbered list; each row becomes a tonal card like the browse grid. */
.j_rank_wrapper > [data-ss-card="ranking"] {box-sizing:border-box;margin-block-end:12px;padding:12px 16px!important;border:0!important;border-radius:var(--ss-r-lg);background:var(--ss-surface)}
.j_rank_wrapper > [data-ss-card="ranking"]::after {content:none!important}
.j_rank_wrapper > [data-ss-card="ranking"] > .g_thumb {width:72px!important;height:96px!important;flex:none;border-radius:var(--ss-r-md);overflow:hidden}
.j_rank_wrapper > [data-ss-card="ranking"] > .f1 {flex:1;min-width:0;width:auto!important;max-width:none!important}
.j_rank_wrapper > [data-ss-card="ranking"] > .g_thumb img {width:100%;height:100%;object-fit:cover}
.j_rank_wrapper > [data-ss-card="ranking"] > .ml8 > .j_add_to_library {border:0!important;padding-inline:12px!important;background:var(--ss-accent-soft)!important;color:var(--ss-accent-text)!important}
.j_rank_wrapper > [data-ss-card="ranking"] > .ml8 > .bt:not(.j_add_to_library) {border:0!important;border-radius:999px;padding-inline:16px;background:var(--ss-accent)!important;color:var(--ss-accent-ink)!important}
${grid} > :not([data-ss-card]) {grid-column:1/-1}
${grid} > [data-ss-card] {
  box-sizing:border-box;width:auto!important;height:auto!important;min-width:0;margin:0!important;padding:12px!important;
  background:var(--ss-surface);border:0;border-radius:var(--ss-r-lg);
}
${grid} > [data-ss-card] > :is(.pr,.g_book_item) {height:auto!important;min-height:0;padding:0!important}
${grid} [data-ss-card] :is(span:has(> .g_thumb),.g_thumb) {
  position:relative;display:block;width:100%!important;height:auto;inset:auto;
}
${grid} [data-ss-card] .g_thumb {
  aspect-ratio:3/4;padding:0;margin-block-end:12px;border-radius:var(--ss-r-md);
}
${grid} [data-ss-card] .g_thumb img {position:static;display:block;width:100%;height:100%;object-fit:cover}
${grid} [data-ss-card] .g_tags:not(:has(.ss-tag-pair)) {height:auto;white-space:normal}
@media (max-width:1035px) {
  html.ss-grid :is(.g_wrap:has(.j_category_wrapper),.ser-wrap:has(.j_result_wrap)) {
    max-width:calc(100vw - 32px)!important;margin-inline:16px!important;
  }
}
@media (max-width:640px) {
  html.ss-grid .g_wrap:has(.j_category_wrapper) {display:block}
  html.ss-grid .g_wrap:has(.j_category_wrapper) > .mr24 {margin-inline-end:0;margin-block-end:16px}
}
  `);

  let darkReaderLock;
  // WebNovel's reader theme is a _color1–3 class on <html> (server-rendered from its tc cookie, re-added by its reader JS).
  // Its paper textures and text colors bleed through StoryShelf's dark themes, so the class stays off while one is on
  // and comes back when StoryShelf goes light or pauses.
  const READER_THEME = /^_color\d$/;
  let readerTheme = '';
  let readerThemeWatch = null;

  function stripReaderTheme() {
    const root = document.documentElement;
    for (const name of root.className.split(/\s+/)) {
      if (!READER_THEME.test(name)) continue;
      readerTheme = name;
      root.classList.remove(name);
    }
  }

  function ownReaderTheme(on) {
    const root = document.documentElement;
    if (on) {
      stripReaderTheme();
      if (!readerThemeWatch) {
        readerThemeWatch = new MutationObserver(stripReaderTheme);
        readerThemeWatch.observe(root, { attributes: true, attributeFilter: ['class'] });
      }
      return;
    }
    readerThemeWatch?.disconnect();
    readerThemeWatch = null;
    if (readerTheme && !root.className.split(/\s+/).some((name) => READER_THEME.test(name))) root.classList.add(readerTheme);
    readerTheme = '';
  }

  function apply(settings, gridPage) {
    const { documentElement: root, head } = document;
    const active = !!settings && settings.enabled !== false;
    const theme = active ? globalThis.StoryShelfUI.THEMES.find(({ id }) => id === settings.theme) : null;
    const dark = !!theme?.dark;
    root.classList.toggle('ss-dark', dark);
    ownReaderTheme(dark);
    if (theme) root.dataset.ssTheme = theme.id;
    else delete root.dataset.ssTheme;
    root.classList.toggle('ss-wide', active && !!settings.wideLayout);
    root.classList.toggle('ss-grid', active && !!settings.cardGrid && gridPage);
    root.classList.toggle('ss-cleanup', active && !!settings.cleanup);
    for (const [key, attr] of [['browseColumns', 'ssCols'], ['libraryColumns', 'ssLibCols']]) {
      const columns = active ? Number(settings[key]) || 0 : 0;
      if (columns > 0) root.dataset[attr] = String(columns);
      else delete root.dataset[attr];
    }

    if (dark) {
      if (!darkReaderLock && !document.querySelector('meta[name="darkreader-lock"]')) {
        darkReaderLock = document.createElement('meta');
        darkReaderLock.setAttribute('name', 'darkreader-lock');
      }
      const parent = head || root;
      if (darkReaderLock && darkReaderLock.parentElement !== parent) parent.appendChild(darkReaderLock);
    } else if (darkReaderLock) {
      darkReaderLock.remove();
      darkReaderLock = null;
    }
  }

  apply(globalThis.WebnovelExtensionStorage.getSettingsSync(), /^\/(?:stories|tags?|search)(?:\/|$)/i.test(location.pathname));
  globalThis.WebnovelExtensionOnRuntime((runtime) => {
    const { route, settings } = runtime || {};
    apply(settings, route?.kind === 'list' && ['stories', 'tags', 'search'].includes(route.page));
    if (settings?.cleanup) {
      for (const element of [document.documentElement, document.body]) {
        element?.classList.remove('didomi-popup-open');
        element?.classList.remove('didomi-no-scroll');
      }
    }
  });
})();
