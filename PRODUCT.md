# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Saketh first, plus public users who install the userscript from GitHub releases. They browse WebNovel for stories to read and read long serials (thousands of chapters), often in a dark room, in Firefox or Chrome with Violentmonkey or Tampermonkey.

## Product Purpose
StoryShelf makes WebNovel calmer to browse and read. It finds stories worth reading faster (filters, tag include and exclude, author blocking), tracks what you read, liked, and follow, and makes the reader comfortable. Success: browsing and reading feel faster and quieter than plain WebNovel, and every feature works on the live site.

## Positioning
It runs inside WebNovel's own pages and keeps WebNovel's links and native library authoritative, instead of replacing the site with a separate app.

## Operating Context
Injected into webnovel.com pages: stories, rankings, search, genres, tags, categories, book pages, chapter reader, and native `/library`. Cloudflare challenges headless browsers, so live checks need a real browser. Violentmonkey Synchronous page mode is needed to avoid a light flash.

## Capabilities and Constraints
- Distribution is a userscript; no browser extension build.
- Surfaces, by priority: browse (filter bar, tag chips, card actions) first; then reader (Contents dialog, reader settings), library dialog and native `/library`, settings panel, book-page action row.
- Every surface uses `src/ui-kit.js` tokens and components.
- Logged-in native library progress is authoritative; missing progress shows as zero, never a fake percentage.
- Site requests go through `WebnovelExtensionStorage.request` (page-context fetch).

## Brand Commitments
- Name: StoryShelf. Dark theme is the default.
- The UI should feel sleek and sit comfortably inside WebNovel's dark UI. Saketh suggested a Material-style feel (2026-12-18).

## Evidence on Hand
README screenshots in `screenshots/` (browse, settings, reader). No testimonials or usage numbers.

## Product Principles
- Never slow the page: StoryShelf work must not add visible lag to browsing or reading.
- Blend in: it should not stand out from WebNovel.
- Few clicks: common actions take one click; avoid button clutter.
- Ship only what works on the live site; a broken feature is worse than a missing one.
