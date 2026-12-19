---
name: StoryShelf
description: Dark tonal controls and bookmark ribbons for WebNovel.
colors:
  primary: "#b4c5ff"
  primary-ink: "#0f1d47"
  primary-soft: "#2e3a63"
  exclude: "#ffb4ab"
  exclude-ink: "#410002"
  exclude-soft: "#4a2730"
  following: "#a5d6a7"
  liked: "#ffb1c8"
  read-later: "#ffd59e"
  ribbon-ink: "#11131c"
  page-ground: "#111114"
  surface: "#1b1c22"
  surface-raised-tone: "#26272e"
  text: "#e4e4ec"
  text-muted: "#aeb0bd"
  divider: "rgba(255,255,255,.08)"
  control-border: "rgba(255,255,255,.28)"
  light-primary: "#3b66f5"
  light-primary-text: "#2246c4"
  light-primary-ink: "#fff"
  light-primary-soft: "rgba(59,102,245,.12)"
  light-exclude: "#d92d4b"
  light-exclude-text: "#a81d38"
  light-exclude-soft: "rgba(217,45,75,.1)"
  light-following: "#1a8f50"
  light-liked: "#d6336c"
  light-read-later: "#c77700"
  light-page-ground: "#f2f2f2"
  light-surface: "#f4f4f7"
  light-surface-raised-tone: "#e9e9ef"
  light-text: "rgba(18,18,23,.9)"
  light-text-muted: "rgba(18,18,23,.64)"
  light-divider: "rgba(18,18,23,.12)"
  light-control-border: "rgba(18,18,23,.48)"
typography:
  dialog-heading:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.4
  panel-heading:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.4
  card-title:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.35
  panel-body:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  toolbar-body:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  button-label:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1
  input-text:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1
  chip-label:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1
  badge-label:
    fontFamily: 'Archivo, "Nunito Sans", system-ui, sans-serif'
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  pill: "999px"
spacing:
  tight-gap: "4px"
  control-gap: "8px"
  section-gap: "12px"
  panel-inset: "16px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    typography: "{typography.button-label}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 12px"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    typography: "{typography.button-label}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 12px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    typography: "{typography.button-label}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 12px"
  button-pressed:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary}"
  button-danger-pressed:
    backgroundColor: "{colors.exclude-soft}"
    textColor: "{colors.exclude}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.input-text}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 10px"
  search-pill:
    backgroundColor: "{colors.surface-raised-tone}"
    textColor: "{colors.text}"
    typography: "{typography.input-text}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "0 10px 0 34px"
  chip:
    backgroundColor: "{colors.surface-raised-tone}"
    textColor: "{colors.text-muted}"
    typography: "{typography.chip-label}"
    rounded: "{rounded.pill}"
    height: "24px"
    padding: "0 10px"
  chip-include:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
  chip-exclude:
    backgroundColor: "{colors.exclude}"
    textColor: "{colors.exclude-ink}"
  chip-removable:
    height: "28px"
    padding: "0 0 0 10px"
  switch:
    backgroundColor: "{colors.control-border}"
    rounded: "{rounded.pill}"
    width: "34px"
    height: "20px"
  switch-checked:
    backgroundColor: "{colors.primary}"
  badge:
    backgroundColor: "{colors.surface-raised-tone}"
    textColor: "{colors.text-muted}"
    typography: "{typography.badge-label}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "0 8px"
  badge-accent:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
  meter:
    backgroundColor: "{colors.divider}"
    rounded: "{rounded.pill}"
    height: "4px"
  segmented-navigation:
    backgroundColor: "{colors.surface-raised-tone}"
    rounded: "{rounded.pill}"
    padding: "4px"
  browse-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "12px"
  library-card:
    backgroundColor: "{colors.surface-raised-tone}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "8px"
  surface:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
  ribbon-reading:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.ribbon-ink}"
    width: "20px"
    height: "26px"
  ribbon-following:
    backgroundColor: "{colors.following}"
    textColor: "{colors.ribbon-ink}"
  ribbon-liked:
    backgroundColor: "{colors.liked}"
    textColor: "{colors.ribbon-ink}"
  ribbon-read-later:
    backgroundColor: "{colors.read-later}"
    textColor: "{colors.ribbon-ink}"
---

# Design System: StoryShelf

## Overview

**Creative North Star: "The Bookmark Shelf"**

A book you have a relationship with wears a ribbon. The ribbon carries that relationship on the cover, where it is visible while you scan. The cover remains the strongest image on the card.

StoryShelf uses Material 3–inspired tonal surfaces against WebNovel's ground. Small filled controls and short labels keep the surrounding UI quiet. WebNovel's header, genre rail, native ADD and READ actions, and cover artwork are host UI, even where StoryShelf adapts their styling.

**Key Characteristics:**

- Cover-first cards with one bookmark ribbon for reading state.
- Dark-first tonal containers with a matching light palette.
- Short rows of pill controls, with SVG icons and visible keyboard focus.

## Colors

Periwinkle marks interaction, charcoal layers organize the UI, and four ribbon colors distinguish reading states.

### Primary

- **Periwinkle** (`#b4c5ff`) and **deep blue ink** (`#0f1d47`): filled primary actions, included tags, enabled switches, and reading ribbons. Ribbons use their own ink.
- **Soft periwinkle** (`#2e3a63`): pressed controls and the current chapter row. Accent text also identifies links and focus outlines.

### Semantic accents

- **Coral** (`#ffb4ab`) and **oxblood ink** (`#410002`): excluded tags and filled negative actions on covers. Shared negative buttons use the softer `exclude-soft` fill when pressed.
- **Leaf green** (`#a5d6a7`): following ribbons and completed progress meters. **Petal pink** (`#ffb1c8`) marks liked ribbons, and **apricot** (`#ffd59e`) marks read-later ribbons.
- **Ribbon ink** (`#11131c`): the SVG mark on each dark-mode ribbon.

### Neutral

- **Near-black ground** (`#111114`), **charcoal** (`#1b1c22`), and **raised charcoal tone** (`#26272e`): use ground behind surfaces, charcoal for containers, and the raised tone for pills and nested library cards.
- **Pale ink** (`#e4e4ec`) is the main text color. **Ash ink** (`#aeb0bd`) is for metadata, neutral chips, placeholders, and secondary labels. Use the subtle divider for section boundaries and the stronger border for outlined controls.
- In light mode, the corresponding surface pair is `#f4f4f7` and `#e9e9ef`. Light primary and exclusion fills use white ink. Use `light-primary-text` and `light-exclude-text` for text on their softer tints.

### Named Rules

**The State Before Decoration Rule.** Reserve the saturated fills for primary actions and actual states. Pair tag exclusion with a strike on the tag or an explicit Exclude label in the active filter row.

## Typography

**UI font:** Archivo, then Nunito Sans, system UI, and sans serif. Keep the same stack across injected controls and the settings shadow root. The UI ramp does not set chapter prose or WebNovel's cover type.

### Hierarchy

- **Dialog and panel headings:** 20px in Library and Contents, 18px in Settings. Library and Settings use weight 700. Panel and dialog copy runs at a 1.4 line height.
- **Card titles:** 14px, weight 600, line height 1.35 in the StoryShelf Library. Titles can use two lines.
- **Body and inputs:** panel copy uses 14px/1.4. Toolbar copy uses 13px/1.4. Inputs use 13px/1 at weight 400, with 16px text in browse inputs on coarse pointers.
- **Controls and metadata:** standard buttons use 13px/1 at weight 600. Small buttons and metadata use 12px. Tags use 12px/1 at weight 500. Badges use 11px/1 at weight 600.
- **Numbers:** use tabular numerals for counts, chapter positions, and progress readouts.

### Named Rules

**The Tabular Counts Rule.** Give changing counts tabular numerals so they hold their place beside labels.

## Layout

Use 4px inside tight clusters, 8px between controls, 12px for section groups, and 16px for panel insets and grid gaps.

- **Browse:** the filter toolbar wraps at narrow widths. Active filters wrap on a separate line, clear of the result count. Keyboard focus reaches their remove buttons after the toolbar controls, in visual order. Expanded fields use a flat auto-fit grid with a 10rem minimum where space allows. The optional browse grid caps at 1160px, with 200px minimum card tracks where space allows and 16px gaps. Wide layout caps at `min(90vw, 1800px)`.
- **Library:** the dialog caps at 1200px, leaves 16px to either viewport edge, and uses 206px card tracks where space allows. Its header wraps at 960px or below. At 500px or below, cards place a 64–88px cover thumbnail alongside the text. The native `/library` grid has six columns by default, then five, four, three, and two at 1100px, 860px, 620px, and 430px. A "Cards per row" select (Auto, 2–10) fixes column counts. In the expanded filter bar it sets `browseColumns` → `html[data-ss-cols]` for the browse grid above 640px, and shows only while Card grid is on. In the native `/library` bar and the Library dialog header it sets `libraryColumns` → `html[data-ss-lib-cols]` for the dialog above 640px and the native grid above 860px. Narrow browse cards keep rating, chapters and an icon-only Add on the card's bottom edge.
- **Settings and Contents:** Settings opens 8px below the site header at the inline end, with a 16px margin and a 360px width cap, so the header's StoryShelf button stays clickable and closes it again. Contents centers within a 680px width cap and scrolls its chapter list beneath the header and search row.

## Elevation & Depth

The filter bar, browse cards, library cards, and segmented tracks use tone for separation. Floating panels use a soft shared shadow. Dialogs dim the host page with a ground-colored scrim (65% for Library, 72% for Contents).

### Shadow Vocabulary

- **Floating surface:** `0 12px 32px rgba(0,0,0,.5)` in dark mode and `0 12px 32px rgba(18,18,23,.16)` in light mode. Used on Settings, dialogs, menus, and the cover action cluster.
- **Cover-edge shadow:** `drop-shadow(0 0 1px rgba(0,0,0,.8)) drop-shadow(0 1px 2px rgba(0,0,0,.6))` keeps the clipped ribbon distinct from cover art.

### Named Rules

**The Tonal Layer Rule.** Keep browse and library cards flat. Use an offset shadow for a floating surface rather than adding an outline to the same layer.

## Shapes

Pills (999px radius) enclose buttons, chips, badges, switches, segmented tracks, and search on the browse toolbar. Use 8px for standard fields and library dialog covers, 12px for library cards and browse grid covers, and 16px for browse grid cards and floating surfaces. Keep covers at 3:4 where StoryShelf sets their shape. The bookmark is square at the cover edge and V-notched at the free edge.

## Components

The shared controls and CSS variables live in `@src/ui-kit.js`. The same `--ss-*` roles exist at the document root and in shadow roots. Component tokens show the dark defaults. The light palette supplies the corresponding roles when dark mode is off.

### Buttons and action clusters

Compact pills carry high-priority actions and grouped book actions. The base button is outlined, 32px high, with 12px horizontal padding and a 6px icon gap. Primary buttons fill with periwinkle, ghost buttons remove the resting outline, and small buttons are 28px high with 10px horizontal padding. Icon-only buttons are 32px square, or 28px when small. Their 16px line icons have accessible names on the buttons.

Default buttons use the raised tone on hover. Primary buttons brighten, and pressed buttons use soft primary or negative fills. The cover action cluster uses solid fills when pressed. Keyboard focus uses a 2px accent outline at a 2px offset. Disabled shared buttons use 45% opacity.

The cover action cluster appears on hover and keyboard focus. It stays visible for a coarse primary pointer. Browse places it at the cover's upper start corner. Rankings use an inline action container to leave the smaller cover clear. Book pages use a separate action row and a library options trigger beside the native Add action (`@src/mark-controls.js`).

### Chips, badges, and meters

Tag chips are filled, borderless 24px pills with 10px horizontal padding. Neutral chips use the raised tone. Included tags use primary with its ink, and excluded tags use coral with a strike. Removable filter chips are 28px high and use a labeled 24px remove target. Their explicit Exclude text replaces the strike (`@src/list-filter.js`, `@src/filter-bar.js`).

Badges are 20px high with 8px horizontal padding. Neutral badges show metadata, and accent badges can show the current chapter. The 4px meter fills with primary and changes to green when complete. Show zero when progress is unknown. Ranking covers use a bare chapter number to fit the narrow cover (`@src/progress-tracker.js`).

### Inputs, switches, and navigation

Fields are filled with the raised tone and have no resting outline, 32px high with 10px horizontal padding. Search fields in the browse toolbar, the Library dialog, and Contents are pills with a leading search icon. Field focus uses an accent border and a keyboard outline. Use muted text for placeholders.

The 34×20px switch uses a 14px white thumb on the neutral track. When checked, the track turns primary and the thumb moves 14px and takes the primary ink. Hide/Dim and library filters use short segmented rows with a soft selected fill. Settings tabs sit on a raised-tone track and give the selected tab a soft primary fill. Settings groups are separated by space, not divider lines (`@src/settings-panel.css`).

### Cards and panels

Browse and library cards hold the cover above the title and metadata, with actions grouped away from the title. Browse grid cards use a 12px inset and a charcoal container. Library cards use an 8px inset, the raised tone, a progress meter, the same bookmark ribbon as browse covers, a new-chapter badge at the cover's lower start corner, and the cover action cluster at the upper start corner on hover or focus. At 500px or below, the action row sits under the text and stays visible (`@src/site-theme.js`, `@src/library-view.js`, `@src/library-enhancer.js`).

Settings is a floating panel with Site and Reader tabs. Library and Contents are borderless dialogs with sticky Library header or Contents volume headers. Contents volume headers are raised-tone bars, chapter rows are pills, and the current chapter uses a soft primary fill with accent text. Hover uses the raised tone, and Contents puts the focus outline inside chapter rows. Keep filter save errors in an alert and empty results beside the toolbar. Library and Contents keep status text near the affected content (`@src/settings-panel.css`, `@src/reader-tools.js`).

### Signature: bookmark ribbon

One noninteractive ribbon hangs from the top of the cover, 12px from the inline end. Its 20×26px body ends in a 7px notch and carries a 12px SVG mark. The ranking ribbon is 14×17px with a 5px notch, a 9px mark, and a 3px inset. Each ribbon has a screen-reader label.

Reading (book), Following (bell), Liked (heart), and Read later (clock) appear in that priority order. Blocked and Not for me books get no ribbon. The 320ms drop plays when a ribbon is added after initial paint. Controls and action-cluster fades use 150ms. Meters and ribbon color changes use 200ms. Respect reduced motion by removing those transitions and the drop.

## Do's and Don'ts

### Do:

- **Do** use one ribbon with its matching SVG mark and accessible label for each marked cover.
- **Do** use the filled 24px tag chips and place 28px active filter chips on their own line.
- **Do** keep the 2px accent focus outline visible on shared controls.
- **Do** reuse the shared `--ss-*` roles in document and shadow-root surfaces.

### Don't:

- **Don't** pin a permanent action bar to every desktop cover. Reveal actions on hover or focus and keep them available on coarse pointers.
- **Don't** outline neutral tag chips or flat browse cards. Use the two container tones for separation.
- **Don't** use color alone to identify a bookmark state. Keep the book, bell, heart, or clock mark.
- **Don't** treat WebNovel's shell, native actions, or cover art as StoryShelf components.
