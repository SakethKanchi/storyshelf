---
version: 1
slug: "src-ui-kit-js"
primary_target: "src/ui-kit.js"
related_targets: ["src/mark-controls.js","src/filter-bar.js"]
---

# Surface brief: StoryShelf browse surfaces (filter bar, tag chips, book cards) and the shared ui-kit

Scope: replacement visual world for every StoryShelf surface via `src/ui-kit.js`; first surface is browse (stories, rankings, search, genre, tags). Mode: operate. Users and constraints: PRODUCT.md.
Must stay: WebNovel's layout and navigation, every working feature, no page slowdown, few clicks.
Feels wrong if: it slows pages, stands out from WebNovel, adds buttons to click, ships features that do not work.

## Direction contract

THESIS: A book you have a relationship with wears a ribbon. State lives on the cover as one colored bookmark ribbon instead of persistent button bars; the category default it refuses is a row of always-visible action buttons on every card.

OWN-WORLD: Material 3 dark tonal surfaces sitting on WebNovel's near-black (#111114): surface containers #1b1c22 / #24252c, primary #b4c5ff on #0f1d47 ink. Filled tonal pill chips with no outlines; include is filled primary, exclude is filled #ffb4ab with a strike. Ribbon colors: reading #b4c5ff, following #a5d6a7, liked #ffb1c8, read later #ffd59e. Archivo type inherited from the site.

STORY: The reader scans covers, sees at a glance which books they are reading, following, liked or saved, narrows results with one flat row of chips, and acts on a card through actions that appear on hover or focus (always shown on touch).

FIRST VIEWPORT: WebNovel header and genre rail unchanged. The filter bar is one flat row: Filters label, search pill, count, Hide/Dim, the enable switch, expand and settings; active filter chips sit on their own line under it, because inline chips collided with the count on the narrower rankings column. The cover grid below; ribbons hang from the top-right edge of covers; hovering a card reveals a pill action cluster on the cover's top-left.

FORM: Bookmark ribbon, position 1 of 7 (impeccable's pick, chosen over the assigned checkout strip), seed:4e99033f216fc136

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
