# Checkpoint — 2026-12-15

## Now
StoryShelf v0.3.1 is a userscript. Nothing is committed. `npm run build` writes `dist/storyshelf.user.js`. Next action: Saketh reviews the work and authorizes a commit, then a release with `storyshelf.user.js` attached.

## Changed
- `src/ui-kit.js` (new): the design system. `--ss-*` tokens on `:root,:host` (dark on `html.ss-dark,:host(.ss-dark)`), `.ss-btn/.ss-chip/.ss-input/.ss-switch/.ss-meter/.ss-badge/.ss-surface`, and Lucide-derived SVG icons via `StoryShelfUI.icon/button`.
- `src/storage-adapter.js`: `request(url, {accept})` runs `unsafeWindow.fetch` from the page. In Firefox it clones options into the page, resolves the URL to absolute, bridges page promises with `exportFunction`, and times out after 10s without an AbortSignal. It returns `{ok, status, url, text(), json()}`.
- `src/content-script.js`: one shared body observer, `WebnovelExtensionAddStyle`, runtime hook.
- `src/site-theme.js` (new): theme applied at document-start (no light flash), darkreader-lock meta, cleanup, wide layout, card grid, dark fixes for paragraph hover, native TOC header, ranking dropdowns, `.g_sub_hd` tabs. Cloudflare challenge pages are skipped.
- `src/filter-bar.js` (new), `src/list-filter.js`, `src/book-detail.js` (new): in-page filter bar (also on comic ranking), tri-state tag chips, chapter badges, author blocking, settings gear.
- `src/mark-controls.js`, `src/progress-tracker.js`: card actions, book-page action row, Add to Library split dropdown (Read later, Open StoryShelf library); 48px on book pages, 36px in the chapter header.
- `src/reader-tools.js` (new): hotkeys, progress bar, justify, hidden comment markers, and a Contents dialog styled like dark-enhanced's.
- `src/library-sync.js`, `src/library-enhancer.js`, `src/library-view.js`: `/library` import (book and comic links; a partly parsed list never marks books removed), hourly refresh, Read later tab, redesigned native toolbar with "Library order".
- `src/settings-panel.*`: Site and Reader tabs, styled without the page stylesheet.
- `test/helpers/dom-fixture.js`: vm contexts get `setTimeout`, `clearTimeout`, `URL`; Element gets `after()`.
- v0.3.1:
  - `src/reader-tools.js`: WebNovel's side-rail Table Of Contents button (`.cha-tools a.j_catalog`) opens the StoryShelf Contents dialog. It uses a window capture click handler.
  - `src/settings-panel.js`: a **StoryShelf** entry after the header Library link (site header and chapter header). It reuses WebNovel's `g_hd_link` classes and stays when StoryShelf is off.
  - `src/site-theme.js`: cleanup hides `.j_getApp` (Download App). Dark fixes: the modal overlay `.g_mod_wrap` is translucent, comment and review modal editors and tool buttons, the Display Options font and size controls, and the book-page Table of Contents rows (`.content-list > li`), which WebNovel stripes near-white in pairs.
  - `src/library-enhancer.js`: a Read later filter on native `/library`. Read-later books that are not in the WebNovel library get StoryShelf-made cards (`ss-native-library-extra`), shown only under Read later.
  - `src/reader-style.js`:
    - With a custom width, paragraphs are capped at 1500px and the column is centered. Wider paragraphs trigger WebNovel's `initAntiOCR`, which mirrors the chapter's second half.
    - The custom font falls back to each chapter's `Genuine_<chapterId>` font.
  - `README.md`: the header entry, Read later, and the Violentmonkey Synchronous page mode tip.

## Verified
- `npm test`: 97 passed, 0 failed. `npm run build`: OK.
- v0.3.1: `npm test` 102 passed; build OK.
- v0.3.1 checks:
  - Headless Chromium, logged out, with the bundle injected:
    - header entry on stories and chapter pages; Download App hidden
    - the rail button opens our Contents dialog
    - Display Options and the review modal are dark
    - at width 3000 on a 2600px viewport, paragraphs are 1500px and centered, and no paragraphs are mirrored
    - removing the cap reproduced the mirroring (45 duplicated paragraphs plus WebNovel's copyright line)
  - Real Firefox, logged in: the native `/library` Read later filter shows a StoryShelf-made card for a read-later book outside the WebNovel library.
  - Violentmonkey injection timing in real Firefox:
    - default settings: the script ran after first paint (about 1000 elements already parsed)
    - with Synchronous page mode: about 29 elements parsed, before first paint
- v0.3.0 real Firefox + Violentmonkey + Dark Reader, logged in, screenshots checked: stories (grid, chips, filter bar), settings panel, native `/library`, library dialog after import (30 books, Reading 24), book page dropdown, chapter Contents dialog (3,253 chapters, current marked), chapter header, comic ranking filter bar (20 cards, no tags in the markup).

## Locked
- Logged-in native library progress is authoritative when available.
- Missing read progress is displayed as zero, never a fake percentage.
- Distribution is a userscript; there is no browser extension build.
- The UI direction is "blend into WebNovel"; dark theme is the default. Every surface uses `src/ui-kit.js`; no emoji icons.
- Filters live in the in-page bar on browse pages, not in the settings panel.
- Site requests go through `WebnovelExtensionStorage.request` (page-context fetch); the sandbox fetch fails in Firefox.

## Open
- The Table of Contents row fix was checked only on a local fixture; Cloudflare blocked the live book page in headless Chromium.
- The custom-font fallback to `Genuine_<id>` is unit-tested only. No protected chapter was found to check it live.
- Real-Firefox checks of chapter pages in v0.3.1 were blocked by Cloudflare challenges.
- The light flash needs Violentmonkey's Synchronous page mode. A userscript cannot run before the manager injects it.
- Not tested in Chrome with Tampermonkey.
- Cloudflare challenges headless Firefox after one or two page loads, so each page was checked after a session restart.
- `/library` shows the native "Time added" sort next to our sort select.
- On `m.webnovel.com`, cross-origin fetches to www will likely fail.
