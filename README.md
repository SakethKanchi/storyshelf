# StoryShelf

StoryShelf keeps a WebNovel reading list quiet and useful. Filter browse pages, mark stories, follow chapter updates, and manage the native library without replacing WebNovel's links.


## Features

- Include and exclude tags across stories, rankings, search, genres, tags, and categories.
- Set minimum rating, chapter, and power-stone thresholds.
- Mark stories as liked, not for me, or blocked.
- Follow stories and check for fresh chapters.
- Track reading progress on book pages and library cards.
- Search, filter, sort, and reset the native WebNovel library.
- Works as a Manifest V3 extension in Chrome and Firefox.

![StoryShelf control desk](screenshots/popup.png)

## Install from a release

Download the browser-specific artifact from the [Releases page](https://github.com/SakethKanchi/storyshelf/releases).

### Chrome

1. Download `storyshelf-chrome-v*.zip` and unzip it.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the unzipped folder.

### Firefox

Firefox releases use a ZIP so clicking the download link does not trigger Firefox's XPI installer. Extract the ZIP before loading it.

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on**.
3. Open the extracted folder and select `manifest.json`.

Temporary Firefox add-ons are removed when Firefox closes. A permanently installable Firefox build requires Mozilla signing through AMO.

## Development

Requires Node.js 18 or newer and the system `zip`/`unzip` tools.

```sh
npm test
npm run build
```

Build output goes to `dist/` and includes SHA-256 checksums for both browser artifacts.

## Privacy

StoryShelf stores settings, marks, follows, and reading progress in the browser's local extension storage. It only requests WebNovel pages and cover images needed for the extension's features. No analytics or external tracking service is bundled.
