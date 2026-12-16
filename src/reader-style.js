(() => {
  'use strict';

  const storage = globalThis.WebnovelExtensionStorage;
  const STYLE_ID = 'storyshelf-reader-style';
  const FONT_FAMILY = 'StoryShelf Reader';
  const FONT_DATA_KEY = 'readerFontData';
  const COLOR = /^#[0-9a-f]{6}$/i;
  let fontFace = null;
  let fontSavedAt = null;
  let applyToken = 0;
  let current = null;
  let unwatch = null;

  function positive(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  }

  // WebNovel reader markup: .cha-page column > .cha-page-in > .cha-content > .cha-words._font_<chapterId> > p.
  function readerCss(settings, hasFont, fontChapterIds = []) {
    const rules = [];
    const width = positive(settings.readerWidth);
    const fontSize = positive(settings.readerFontSize);
    const lineHeight = positive(settings.readerLineHeight);
    if (width) {
      // Match WebNovel's side-panel layout above its narrow-screen breakpoint.
      const available = '100vw - 520px';
      // WebNovel's anti-OCR check mirrors the chapter's second half once a paragraph is wider than 1500px.
      rules.push(`.cha-page{max-width:${width}px!important}`, '.cha-page-in .j_contentWrap{max-width:1500px;margin-inline:auto}',
        '.cha-paragraph{box-sizing:border-box!important;max-width:1500px!important}',
        `@media (min-width:1301px){._sd_on .cha-page{max-width:min(${width}px,calc(${available}))!important}body .cha-modal{margin-left:calc(min(${width}px,${available}) / 2 - 199px)!important}}`);
    }
    if (COLOR.test(settings.readerBackground)) {
      rules.push(`html,body,.cha-page{background:${settings.readerBackground}!important;border-color:transparent!important}`);
    }
    if (COLOR.test(settings.readerTextColor)) {
      rules.push(`.cha-page,.cha-tit,.cha-content,.cha-words p{color:${settings.readerTextColor}!important}`);
    }
    if (hasFont) {
      rules.push(`.cha-page-in,.cha-words,.cha-words p{font-family:"${FONT_FAMILY}",serif!important}`);
      // Protected chapters draw some characters (such as fi and fl) only with WebNovel's per-chapter Genuine_<id> font.
      for (const id of fontChapterIds) {
        rules.push(`.cha-words._font_${id},.cha-words._font_${id} p{font-family:"${FONT_FAMILY}",Genuine_${id},serif!important}`);
      }
    }
    if (fontSize) rules.push(`.cha-words{font-size:${fontSize}px!important}`);
    if (lineHeight) rules.push(`.cha-words{line-height:${lineHeight}!important}`);
    return rules.join('\n');
  }

  function fontBytes(dataUrl) {
    const binary = atob(String(dataUrl).split(',')[1] || '');
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes.buffer;
  }

  async function loadFontFace(dataUrl) {
    const face = new FontFace(FONT_FAMILY, fontBytes(dataUrl));
    await face.load();
    return face;
  }

  function removeFont() {
    if (fontFace) document.fonts.delete(fontFace);
    fontFace = null;
    fontSavedAt = null;
  }

  async function useFont(meta) {
    if (!meta) {
      removeFont();
      return false;
    }
    if (fontFace && fontSavedAt === meta.savedAt) return true;
    try {
      const face = await loadFontFace(await storage.get(FONT_DATA_KEY));
      removeFont();
      document.fonts.add(face);
      fontFace = face;
      fontSavedAt = meta.savedAt;
      return true;
    } catch {
      return false;
    }
  }

  function chapterFontIds() {
    const ids = new Set();
    for (const words of document.querySelectorAll('.cha-words')) {
      const id = words.className.match(/(?:^|\s)_font_(\d+)(?:\s|$)/)?.[1];
      if (id) ids.add(id);
    }
    return [...ids];
  }

  function writeStyle(css) {
    const style = document.getElementById(STYLE_ID);
    if (!css) style?.remove();
    else if (!style) globalThis.WebnovelExtensionAddStyle(STYLE_ID, css);
    else if (style.textContent !== css) style.textContent = css;
  }

  // WebNovel appends neighbouring chapters while you scroll; each brings its own Genuine font.
  function watchChapters(on) {
    if (on && !unwatch) {
      unwatch = globalThis.WebnovelExtensionOnDomChange?.(() => {
        if (fontFace && current) writeStyle(readerCss(current.settings, true, chapterFontIds()));
      }) || null;
    } else if (!on && unwatch) {
      unwatch();
      unwatch = null;
    }
  }

  async function apply(runtime) {
    const token = ++applyToken;
    current = runtime;
    let css = '';
    let hasFont = false;
    if (runtime?.route.kind === 'chapter' && /^\/book\//i.test(location.pathname)) {
      hasFont = await useFont(runtime.settings.readerFont);
      if (token !== applyToken) return;
      css = readerCss(runtime.settings, hasFont, hasFont ? chapterFontIds() : []);
    } else removeFont();
    watchChapters(hasFont);
    writeStyle(css);
  }

  globalThis.StoryShelfReader = Object.freeze({ readerCss, loadFontFace, FONT_DATA_KEY });
  globalThis.WebnovelExtensionOnRuntime?.(apply);
})();
