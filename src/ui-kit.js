(() => {
  'use strict';

  // Design tokens and shared components for every StoryShelf surface.
  // Look: Material 3 tonal surfaces on WebNovel's own ground. Archivo type, filled pill chips without outlines,
  // and a bookmark ribbon (.ss-ribbon) that shows a book's state on its card.
  // Light values follow WebNovel's own palette; html.ss-dark switches every surface to the dark theme.
  // :host / :host(.ss-dark) repeat the tokens inside shadow roots, so they never depend on page inheritance.
  // Named dark themes add [data-ss-theme] and override only the colors; swatch shows bg, surface, accent, brand.
  const THEMES = [
    { id: 'dark', label: 'Dark', dark: true, swatch: ['#111114', '#1b1c22', '#b4c5ff', '#ffb1c8'] },
    { id: 'light', label: 'Light', dark: false, swatch: ['#f2f2f2', '#e9e9ef', '#3b66f5', '#eb1551'] },
    { id: 'catppuccin', label: 'Catppuccin', dark: true, palette: {
      bg: '#1e1e2e', surface: '#313244', surface2: '#45475a', text: '#cdd6f4', text2: '#a6adc8',
      accent: '#cba6f7', brand: '#f5c2e7', danger: '#f38ba8', success: '#a6e3a1', later: '#f9e2af', ink: '#11111b' } },
    { id: 'rose-pine', label: 'Rosé Pine', dark: true, palette: {
      bg: '#191724', surface: '#1f1d2e', surface2: '#26233a', text: '#e0def4', text2: '#908caa',
      accent: '#c4a7e7', brand: '#ebbcba', danger: '#eb6f92', success: '#9ccfd8', later: '#f6c177', ink: '#191724' } },
    { id: 'tokyo-night', label: 'Tokyo Night', dark: true, palette: {
      bg: '#1a1b26', surface: '#1f2335', surface2: '#292e42', text: '#c0caf5', text2: '#a9b1d6',
      accent: '#7aa2f7', brand: '#bb9af7', danger: '#f7768e', success: '#9ece6a', later: '#e0af68', ink: '#1a1b26' } },
  ];
  for (const theme of THEMES) if (theme.palette) theme.swatch = ['bg', 'surface', 'accent', 'brand'].map((key) => theme.palette[key]);
  const themeCss = THEMES.filter((theme) => theme.palette).map(({ id, palette: p }) => {
    const soft = (color, share) => `color-mix(in srgb,${color} ${share}%,${p.surface})`;
    return `html.ss-dark[data-ss-theme="${id}"],:host(.ss-dark[data-ss-theme="${id}"]){--ss-bg:${p.bg};--ss-surface:${p.surface};--ss-surface-2:${p.surface2};--ss-text:${p.text};--ss-text-2:${p.text2};`
      + `--ss-accent:${p.accent};--ss-accent-text:${p.accent};--ss-accent-ink:${p.ink};--ss-accent-soft:${soft(p.accent, 24)};--ss-brand:${p.brand};`
      + `--ss-danger:${p.danger};--ss-danger-text:${p.danger};--ss-danger-ink:${p.ink};--ss-danger-soft:${soft(p.danger, 18)};`
      + `--ss-success:${p.success};--ss-success-text:${p.success};--ss-success-soft:${soft(p.success, 18)};`
      + `--ss-rib-reading:${p.accent};--ss-rib-follow:${p.success};--ss-rib-like:${p.brand};--ss-rib-later:${p.later};--ss-rib-ink:${p.ink}}`;
  }).join('\n');
  const css = `
:root,:host{--ss-font:Archivo,"Nunito Sans",system-ui,sans-serif;--ss-accent:#3b66f5;--ss-accent-text:#2246c4;--ss-accent-ink:#fff;--ss-accent-soft:rgba(59,102,245,.12);--ss-brand:#eb1551;--ss-danger:#d92d4b;--ss-danger-text:#a81d38;--ss-danger-soft:rgba(217,45,75,.1);--ss-success:#1a8f50;--ss-success-text:#11693a;--ss-success-soft:rgba(26,143,80,.1);--ss-bg:#f2f2f2;--ss-surface:#f4f4f7;--ss-surface-2:#e9e9ef;--ss-text:rgba(18,18,23,.9);--ss-text-2:rgba(18,18,23,.64);--ss-border:rgba(18,18,23,.12);--ss-border-strong:rgba(18,18,23,.48);--ss-shadow:0 12px 32px rgba(18,18,23,.16);--ss-r-sm:8px;--ss-r-md:12px;--ss-r-lg:16px;--ss-ease:cubic-bezier(.2,.8,.2,1);--ss-danger-ink:#fff;--ss-chip-hover:rgba(18,18,23,.1);--ss-rib-reading:#3b66f5;--ss-rib-follow:#1a8f50;--ss-rib-like:#d6336c;--ss-rib-later:#c77700;--ss-rib-ink:#fff}
html.ss-dark,:host(.ss-dark){color-scheme:dark;--ss-accent:#b4c5ff;--ss-accent-text:#b4c5ff;--ss-accent-ink:#0f1d47;--ss-accent-soft:#2e3a63;--ss-brand:#ffb1c8;--ss-danger:#ffb4ab;--ss-danger-text:#ffb4ab;--ss-danger-ink:#410002;--ss-danger-soft:#4a2730;--ss-success:#a5d6a7;--ss-success-text:#a5d6a7;--ss-success-soft:#23392a;--ss-bg:#111114;--ss-surface:#1b1c22;--ss-surface-2:#26272e;--ss-text:#e4e4ec;--ss-text-2:#aeb0bd;--ss-border:rgba(255,255,255,.08);--ss-border-strong:rgba(255,255,255,.28);--ss-shadow:0 12px 32px rgba(0,0,0,.5);--ss-chip-hover:rgba(255,255,255,.08);--ss-rib-reading:#b4c5ff;--ss-rib-follow:#a5d6a7;--ss-rib-like:#ffb1c8;--ss-rib-later:#ffd59e;--ss-rib-ink:#11131c}
${themeCss}
.ss-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--ss-border-strong);border-radius:999px;background:transparent;color:var(--ss-text);font:600 13px/1 var(--ss-font);white-space:nowrap;cursor:pointer;transition:background-color .15s var(--ss-ease),border-color .15s var(--ss-ease),color .15s var(--ss-ease)}
.ss-btn:hover{background:var(--ss-surface-2);border-color:var(--ss-text-2)}
.ss-btn:focus-visible,.ss-chip:focus-visible,.ss-input:focus-visible,.ss-switch:focus-visible{outline:2px solid var(--ss-accent);outline-offset:2px}
.ss-btn:disabled{opacity:.45;cursor:default;background:transparent}
.ss-btn--primary{background:var(--ss-accent);border-color:transparent;color:var(--ss-accent-ink)}
.ss-btn--primary:hover{background:var(--ss-accent);border-color:transparent;filter:brightness(1.08)}
.ss-btn--ghost{border-color:transparent}
.ss-btn--sm{height:28px;padding:0 10px;font-size:12px}
.ss-btn--icon{width:32px;padding:0}
.ss-btn--icon.ss-btn--sm{width:28px}
.ss-btn[aria-pressed="true"]{background:var(--ss-accent-soft);border-color:transparent;color:var(--ss-accent-text)}
.ss-btn--danger[aria-pressed="true"]{background:var(--ss-danger-soft);border-color:transparent;color:var(--ss-danger-text)}
.ss-icon{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.ss-chip{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 10px;border:0;border-radius:999px;background:var(--ss-surface-2);color:var(--ss-text-2);font:500 12px/1 var(--ss-font);cursor:pointer;transition:background-color .15s var(--ss-ease),color .15s var(--ss-ease)}
.ss-chip:hover{background-image:linear-gradient(var(--ss-chip-hover),var(--ss-chip-hover));color:var(--ss-text)}
.ss-chip[data-state="include"]{background-color:var(--ss-accent);color:var(--ss-accent-ink)}
.ss-chip[data-state="exclude"]{background-color:var(--ss-danger);color:var(--ss-danger-ink);text-decoration:line-through}
.ss-input{box-sizing:border-box;height:32px;min-width:0;padding:0 10px;border:1px solid transparent;border-radius:var(--ss-r-sm);background:var(--ss-surface-2);color:var(--ss-text);font:400 13px/1 var(--ss-font)}
.ss-input::placeholder{color:var(--ss-text-2)!important;opacity:1}
select.ss-input{appearance:auto!important;padding-right:4px}
.ss-input:focus{border-color:var(--ss-accent)}
.ss-switch{appearance:none;position:relative;flex:none;width:34px;height:20px;margin:0;border-radius:999px;background:var(--ss-border-strong);cursor:pointer;transition:background-color .15s var(--ss-ease)}
.ss-switch::after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .15s var(--ss-ease)}
.ss-switch:checked{background:var(--ss-accent)}
.ss-switch:checked::after{transform:translateX(14px);background:var(--ss-accent-ink)}
.ss-meter{display:block;height:4px;border-radius:999px;background:var(--ss-border);overflow:hidden}
.ss-meter>span{display:block;height:100%;border-radius:inherit;background:var(--ss-accent);transition:width .2s var(--ss-ease)}
.ss-meter[data-done="true"]>span{background:var(--ss-success)}
.ss-badge{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;background:var(--ss-surface-2);color:var(--ss-text-2);font:600 11px/1 var(--ss-font);font-variant-numeric:tabular-nums}
.ss-badge--accent{background:var(--ss-accent);color:var(--ss-accent-ink)}
.ss-surface{background:var(--ss-surface);color:var(--ss-text);border:0;border-radius:var(--ss-r-lg);box-shadow:var(--ss-shadow)}
.ss-ribbon{position:absolute;z-index:2;inset-block-start:0;inset-inline-end:12px;box-sizing:border-box;display:flex;justify-content:center;width:20px;height:26px;padding-block-start:8px;background:var(--ss-ribbon);color:var(--ss-rib-ink);filter:drop-shadow(0 0 1px rgba(0,0,0,.8)) drop-shadow(0 1px 2px rgba(0,0,0,.6));pointer-events:none;transition:background-color .2s var(--ss-ease)}
.ss-ribbon::after{content:"";position:absolute;inset-block-start:100%;inset-inline:0;border-inline:10px solid var(--ss-ribbon);border-block-end:7px solid transparent;transition:border-color .2s var(--ss-ease)}
.ss-ribbon .ss-icon{width:12px;height:12px;stroke-width:2.4}
.ss-ribbon[data-drop]{animation:ss-ribbon-drop .32s cubic-bezier(.05,.7,.1,1)}
@keyframes ss-ribbon-drop{from{transform:translateY(-14px);opacity:0}}
.ss-visually-hidden{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.ss-ribbon[data-kind="reading"]{--ss-ribbon:var(--ss-rib-reading)}
.ss-ribbon[data-kind="follow"]{--ss-ribbon:var(--ss-rib-follow)}
.ss-ribbon[data-kind="like"]{--ss-ribbon:var(--ss-rib-like)}
.ss-ribbon[data-kind="later"]{--ss-ribbon:var(--ss-rib-later)}
.ss-muted{color:var(--ss-text-2)}
.ss-num{font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.ss-btn,.ss-chip,.ss-switch,.ss-switch::after,.ss-meter>span,.ss-ribbon,.ss-ribbon[data-drop],.ss-ribbon::after{transition:none;animation:none}}
`;

  // 24px-grid line icons, drawn with currentColor. Paths adapted from Lucide (ISC license).
  const ICONS = {
    like: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
    dislike: '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>',
    block: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    follow: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    blockAuthor: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m17 8 5 5"/><path d="m22 8-5 5"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    filters: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
    list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    settings: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  };
  const parsedIcons = new Map();

  // Returns a decorative <svg class="ss-icon">; the control that holds it carries the accessible name.
  // Each icon is parsed once and cloned afterwards, because HTML parsing per card was a hot spot.
  function icon(name) {
    let svg = parsedIcons.get(name);
    if (!svg) {
      const template = document.createElement('template');
      template.innerHTML = `<svg class="ss-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
      svg = template.content.firstChild;
      parsedIcons.set(name, svg);
    }
    return svg.cloneNode(true);
  }

  // Returns <button type="button" class="ss-btn …">. variant: primary | ghost | danger; size: sm.
  // With iconOnly, label becomes the aria-label and tooltip. pressed (boolean) sets aria-pressed.
  function button(label, { iconName, variant, size, iconOnly, pressed } = {}) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = ['ss-btn', variant && `ss-btn--${variant}`, size && `ss-btn--${size}`, iconOnly && 'ss-btn--icon'].filter(Boolean).join(' ');
    if (iconName) element.append(icon(iconName));
    if (iconOnly) {
      element.setAttribute('aria-label', label);
      element.title = label;
    } else {
      element.append(label);
    }
    if (pressed !== undefined) element.setAttribute('aria-pressed', String(pressed));
    return element;
  }

  const RIBBONS = { reading: ['Reading', 'book'], follow: ['Following', 'follow'], like: ['Liked', 'heart'], later: ['Read later', 'clock'] };

  // Fills a .ss-ribbon with its kind's icon, a cue beyond color, and a hidden label for screen readers.
  function paintRibbon(ribbon, kind) {
    const [label, iconName] = RIBBONS[kind];
    const text = document.createElement('span');
    text.className = 'ss-visually-hidden';
    text.textContent = label;
    ribbon.dataset.kind = kind;
    ribbon.replaceChildren(icon(iconName), text);
  }

  // Returns a "Cards per row" <select>: 0 = Auto, then 2–10. The caller sets its value and saves changes.
  function columnsPicker(label) {
    const picker = document.createElement('select');
    picker.className = 'ss-input';
    picker.setAttribute('aria-label', label);
    for (const n of [0, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const option = document.createElement('option');
      option.value = String(n);
      option.textContent = n ? `${n} per row` : 'Auto per row';
      picker.appendChild(option);
    }
    return picker;
  }

  if (!document.getElementById('storyshelf-ui-kit')) {
    const style = document.createElement('style');
    style.id = 'storyshelf-ui-kit';
    style.textContent = css;
    document.documentElement.appendChild(style);
  }

  globalThis.StoryShelfUI = Object.freeze({ css, icon, button, paintRibbon, columnsPicker, THEMES, ICON_NAMES: Object.keys(ICONS) });
})();
