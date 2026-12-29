# Checkpoint — 2026-12-29

## Now
Version 0.3.4 holds the library "new chapters" badge fix. Userscript managers update from the latest GitHub release, so they get it only once v0.3.4 is released with `dist/storyshelf.user.js`. Next action: Saketh authorizes that release and checks the badge on the logged-in /library page. Earlier state, from 2026-12-18:

v0.3.2 is released. On top of it, an uncommitted UI redesign made with the impeccable skill: "Bookmark ribbon" in a Material 3 tonal dark world. Next action: Saketh checks it in real Firefox with Violentmonkey (logged in), then authorizes a commit and a release. Commit with it: PRODUCT.md, DESIGN.md, `.impeccable/design.json`, `.impeccable/surfaces/`; `.impeccable/review/` and `.impeccable/mocks/` are scratch.

## Changed
- `src/library-sync.js`, `src/library-enhancer.js`, `src/progress-tracker.js` (2026-12-29): the new-chapter count on a book WebNovel flags as updated is the chapters left to read, not a placeholder 1; reading lowers it. Tests in `test/library-enhancer.test.js` and `test/progress-tracker.test.js`.
- `PRODUCT.md` (new): product facts, users, principles (never slow the page, blend in, few clicks, ship only what works).
- `DESIGN.md`, `.impeccable/design.json` (new): the design system, written from the shipped code.
- `.impeccable/surfaces/src-ui-kit-js.md` (new): surface brief and direction contract for the browse surfaces.
- `src/ui-kit.js`: Material 3 tonal tokens (dark: surface #1b1c22, primary #b4c5ff; light surfaces tinted #f4f4f7 / #e9e9ef), filled pill chips without outlines, tonal pressed state, borderless `.ss-surface`, new `.ss-ribbon` (icon plus hidden label, drop-in motion only when the reader marks a book, off under reduced motion), `.ss-visually-hidden`, `heart` and `clock` icons.
- `src/mark-controls.js`: one ribbon per card on the cover (reading > following > liked > read later; none for not-for-me or blocked); card actions are one pill toolbar at the cover's top-left, shown on hover or focus, always on `(pointer:coarse)`; marked cards no longer keep the toolbar visible.
- `src/filter-bar.js`: borderless tonal bar; search pill moved from the drawer into the row; active chips on their own line after the row (DOM order matches); the "Search:" chip removed; the enable switch has a tooltip.
- `src/progress-tracker.js`: ranking thumbnails show the bare chapter number; the full label is the tooltip.
- `src/site-theme.js`, `src/list-filter.js`, `src/library-view.js`, `src/library-enhancer.js`: grid cards, tags, library cards and tabs lose their outlines; tag chips are tonal.
- `test/mark-controls.test.js`: regression test for ribbon kind, precedence and removal.
- `src/library-view.js`: Library dialog cards get the bookmark ribbon, the hover/focus action pill over the cover, the new-chapter badge at the cover's bottom; pill search and sort; header divider removed.
- `src/reader-tools.js`: Contents dialog is borderless; pill search with icon, raised-tone volume bars, pill chapter rows; no divider lines.
- `src/settings-panel.{js,html,css}`: the StoryShelf header button, the filter-bar gear and the menu command toggle the panel (`StoryShelfSettings.toggle`); the panel opens below the site header so the header button is never covered; Theme section replaces the Dark/Light toggle; tabs, groups and kbd lose outlines.
- `src/site-theme.js`, `src/library-enhancer.js`, `src/storage-adapter.js`: `browseColumns` (sets `html[data-ss-cols]`, browse grid) and `libraryColumns` (sets `html[data-ss-lib-cols]`, Library dialog and native /library) settings, default 0 = auto. Picked with `StoryShelfUI.columnsPicker` in the filter bar fields, the native /library bar and the Library dialog header; no longer in Settings.
- `src/site-theme.js` `ownReaderTheme`: while a dark StoryShelf theme is on, WebNovel's reader class (`_color1`–`_color3` on `<html>`, from its `tc` cookie) is removed and kept off with a MutationObserver; it comes back for Light or when paused.
- `src/ui-kit.js` `THEMES`: Dark, Light, Catppuccin (Mocha), Rosé Pine, Tokyo Night (Night). Named themes keep `ss-dark` and add `html[data-ss-theme]` / `:host([data-ss-theme])` color overrides. Settings has a Theme section of swatch buttons.
- Uncommitted on top of `f8382d7`: the `ownReaderTheme` change above and its test.
- `src/book-state.js` (`ribbonKind`), `src/ui-kit.js` (`paintRibbon`, filled tonal `.ss-input`): ribbon logic shared by browse and Library.
- `test/settings-panel.test.js`, `test/site-theme.test.js`: toggle-closes regression tests; columns clamp and apply tests.
- `screenshots/browse.png`, `screenshots/settings.png`: new look. `screenshots/reader.png` still shows the old look.

## Verified
- 2026-12-29, badge fix: `npm test`: 113 passed, 0 failed. `npm run build`: OK. Not verified in a browser.
- `npm test`: 104 passed, 0 failed. `npm run build`: OK.
- `impeccable detect --json --changed`: 5 drift notes against DESIGN.md (ribbon drop-shadow blacks, 16px coarse-pointer input, one site-theme shadow, a false positive on the unstyled settings HTML); none are layout bugs.
- Headless Chromium at 1280px: header StoryShelf button opens and closes the panel; filter-bar gear opens it; "Cards per row" 5 gives 5 browse columns after reload; Library dialog shows all four ribbon kinds and the hover action pill; Contents dialog checked on an intercepted chapter page with the real catalog.
- Headless Chromium, logged out, live webnovel.com with the built bundle injected after load and seeded GM storage: stories grid (rest, hover, mark Like adds a pink ribbon), dim mode with all four ribbon kinds, filter drawer, settings panel, library dialog, power ranking rows, 390px with touch emulation, light theme. Reduced motion disables the ribbon drop (computed `animation-name: none`). Tab order in the bar: search, Hide, Dim, switch, expand, settings, chip remove buttons.
- impeccable finish review (separate reviewer): `ship` after two fix rounds. Not checked by it: light theme, library dialog after the last build, motion, tooltip.
- Not verified: real Firefox + Violentmonkey, logged in; a live chapter page; Chrome + Tampermonkey; settings changes applying without reload (the test shim has no change listener).

## Locked
- "N new chapters" on a book WebNovel flags as updated means chapters left to read (Saketh, 2026-12-29).
- Logged-in native library progress is authoritative when available.
- Missing read progress is displayed as zero, never a fake percentage.
- Distribution is a userscript; there is no browser extension build.
- UI direction (2026-12-18, replaces "blend into WebNovel"): StoryShelf has its own Material 3 tonal look that sits inside WebNovel's dark UI; book state shows as one bookmark ribbon per cover; card actions appear on hover or focus. Dark theme is the default. Every surface uses `src/ui-kit.js`; DESIGN.md records the system; no emoji icons.
- Filters live in the in-page bar on browse pages, not in the settings panel.
- Site requests go through `WebnovelExtensionStorage.request` (page-context fetch); the sandbox fetch fails in Firefox.

## Open
- On screens narrower than about 1400px the open settings panel covers the filter-bar gear; the header button and the panel's close button still close it.
- In narrow Library cards the hover action pill covers the ribbon while shown.
- "Rows" are not configurable: WebNovel decides how many books a page loads.
- `screenshots/reader.png` still shows the old look (live chapter pages are blocked by Cloudflare in headless Chromium).
- The Table of Contents row fix was checked only on a local fixture; Cloudflare blocked the live book page in headless Chromium.
- The custom-font fallback to `Genuine_<id>` is unit-tested only.
- The light flash needs Violentmonkey's Synchronous page mode.
- `/library` shows the native "Time added" sort next to our sort select.
- On `m.webnovel.com`, cross-origin fetches to www will likely fail.
