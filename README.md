# StoryShelf

StoryShelf makes WebNovel calmer to browse and read. It adds a dark theme, filters on browse pages, marks and follows, a better reader, and a library view, without replacing WebNovel's links.

StoryShelf is a userscript. The older browser extension (v0.1.x) lives on the [`extension`](https://github.com/SakethKanchi/storyshelf/tree/extension) branch and is no longer developed.


## Features

- Site: dark theme, cleanup (cookie wall, app banner, empty ads, tips), cover-card grid, and wide layout.
- Filter bar on stories, rankings, search, genres, tags, and categories: text search, include and exclude tags, minimum rating, chapters, and power stones, sorting, and hide or dim.
- Click a tag on any card to hide it, require it, or clear it.
- Chapter counts on every card, and Block author to hide an author's books.
- Mark stories as liked, not for me, or blocked; follow stories and check for new chapters.
- Track reading progress on cards, book pages, and the native library, which also gets search, filters, and sorting.
- Reader: width, font size, line height, colors, your own font file, justified text, hidden comment markers, a reading progress bar, a searchable table of contents, and keyboard shortcuts (← → chapters, + − font size).

![Browse page with the dark theme, card grid, filter bar, and tag chips](screenshots/browse.png)

![StoryShelf settings opened from the top bar](screenshots/settings.png)

![Chapter reader with the searchable Contents dialog](screenshots/reader.png)

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open [storyshelf.user.js](https://github.com/SakethKanchi/storyshelf/releases/latest/download/storyshelf.user.js) and confirm the install.

The manager checks the same URL for updates.

To stop the light flash before the dark theme loads, let the manager run StoryShelf before the page draws. In Violentmonkey, open Settings, then Advanced, and turn on **Synchronous page mode**.

## Use

- The gear next to **Library** in WebNovel's top bar opens StoryShelf settings (Site and Reader tabs). The userscript manager's menu has the same command.
- **Open StoryShelf library** opens your saved books, marks, and follows. It is in the manager's menu, the Add to Library dropdown, and the native `/library` page.

Filters live in the bar above the results on browse pages. On the native `/library` page, **Read later** lists every book you saved for later, including books that are not in your WebNovel library.

## Development

Requires Node.js 18 or newer.

```sh
npm test
npm run build
```

The build writes `dist/storyshelf.user.js`. Open that file in a browser with a userscript manager to install your local build.

## Privacy

StoryShelf stores settings, marks, follows, reading progress, and your reader font in the userscript manager's storage. It only requests WebNovel pages needed for its features. No analytics or external tracking service is bundled.
