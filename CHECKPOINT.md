# CHECKPOINT

## Now
- Extension display name is now `StoryShelf`; icon direction selected: B · Reading Owl.
- Added the finalized Reading Owl icon as four optimized PNGs in `icons/` (16, 32, 48, and 128px), with MV3 manifest/action references and asset regression tests.
- Native `/library` receives a responsive reading toolbar and card enhancements through `src/library-enhancer.js`; toolbar now has All, In progress, Up to date, and Liked filters.
- Toolbar provides title search, All/In progress/Up to date/Liked filters, Recently read/Title A–Z/Progress sorting, counts, Clear, and Check for new chapters. Clear and chapter refresh are grouped at the header's right edge.
- Native cards retain WebNovel links while adding progress meters, accessible progress labels, Continue reading/Read new chapters links, and stored fresh-chapter badges.
- Last-row cards explicitly allow natural height/overflow so meters are not clipped before the footer.
- Removed the experimental `/book/<id>` overview enhancer after its broad `MutationObserver` caused repeated render/storage work and browser instability.
- `/book/*` now gets a low-overhead Follow button in the existing detail actions; it stores canonical ID, title, cover, and followed state in the extension library without a detail observer.
- Page audit fixes: progress cards no longer rewrite identical text or react to their own mutations; list mark scans skip irrelevant DOM churn/detail rescans; `/tag/*`/`/tags/*`/genre/category slugs feed filtering; native library IDs/status and popup fallbacks are corrected; every list adapter owns `.g_col`, including ranking and `/library-list`.
- Ranking refresh fix: live WebNovel cards are `section.g_hr` rows, so ranking now has an explicit `section.g_hr` selector; a lightweight body watcher reattaches/reapplies filters when infinite-scroll replaces/appends result rows.
- Comprehensive filter fixtures cover stories, ranking, search, genre/genres, tag/tags, category/categories, library-list, and native library behavior. Firefox/Chromium live ranking test applied include `action` + exclude `harem`, verified first rows, scrolled to load 40 rows, and verified all 16 visible rows matched after refresh.
- Verification: `node --check src/library-enhancer.js && node --test test/*.test.js` — 77 passed; live authenticated Chromium showed the four filters, Up to date returned 3 books, Liked returned 0 of 30 for this profile, Clear restored 30 books, and console/page errors were both zero.
- Repository was deleted and recreated after removing the personal library screenshot; only the sanitized popup screenshot remains.
- Repository: https://github.com/SakethKanchi/storyshelf
- Release: https://github.com/SakethKanchi/storyshelf/releases/tag/v0.1.1
- Release assets: browser-specific Chrome ZIP, Firefox ZIP, and `SHA256SUMS.txt`; public downloads smoke-tested with HTTP 200.
- Firefox crash mitigation: release no longer exposes an `.xpi`; the Firefox ZIP avoids triggering Firefox's XPI installer on download and must be loaded from `manifest.json` via `about:debugging`.
- Verification for v0.1.1: `npm test` — 78 passed; Chrome and Firefox ZIP downloads returned matching SHA-256 checksums; old XPI URL remains HTTP 404.
- Ponytail audit cleanup: shared test DOM/VM helpers replaced duplicated route fixtures and loaders; removed redundant storage fallbacks, mirrored layout fields, and a tautological ID branch.
- Verification after cleanup: `npm test` — 78 passed; working tree contains only the audit changes and checkpoint update.

## Locked decisions
- Logged-in native library progress is authoritative when available.
- Missing read progress is displayed as zero, never a fake percentage.
- User authorized the initial commit, GitHub push, and public v0.1.0 release.
