// The components the canvases compose, drawn from the tokens. Each one names the piece of the
// shell that implements it (`impl`), so a screen and its code use the same parts. Every function
// returns markup; `kitCss` styles it with the tokens' custom properties.
import { readFileSync } from "node:fs";
import { apps, palette } from "./tokens.mjs";
import { icon, glyph } from "./icons.mjs";

export { icon, glyph };

const covers = readFileSync(new URL("./covers.css", import.meta.url), "utf8");

export const impl = {
  tile: "shell/app/src/views/carlos-start.js, lc-tile-grid",
  appIcon: "shell/app/icons/os-app-*.svg, lc-icon",
  window: "shell/app/src/views/carlos-windows.js",
  taskbar: "shell/app/src/views/carlos-taskbar.js",
  navPane: "the app's nav pane (Files, Settings)",
  commandBar: "the app's command bar",
  listRow: "shell/app/src/views/carlos-app-files.js rows",
};

export const kitCss = `
@font-face { font-family: "Selawik"; src: url("../assets/fonts/selawkl.ttf"); font-weight: 300; }
@font-face { font-family: "Selawik"; src: url("../assets/fonts/selawksl.ttf"); font-weight: 350; }
@font-face { font-family: "Selawik"; src: url("../assets/fonts/selawk.ttf"); font-weight: 400; }
@font-face { font-family: "Selawik"; src: url("../assets/fonts/selawksb.ttf"); font-weight: 600; }
@font-face { font-family: "Selawik"; src: url("../assets/fonts/selawkb.ttf"); font-weight: 700; }
${covers}
* { box-sizing: border-box; }
html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; }
body { background: var(--ground); color: var(--text); font: var(--type-body); -webkit-font-smoothing: antialiased; }
.wall { background: linear-gradient(rgba(6, 8, 18, 0.25), rgba(6, 8, 18, 0.45)), url("../assets/wallpaper.png") center / cover; }
.wall.dawn { background-image: linear-gradient(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0)), url("../assets/wallpaper-dawn.png"); }
.fill { position: absolute; inset: 0; }
.col { display: flex; flex-direction: column; }
.row { display: flex; align-items: center; }
.grow { flex: 1; min-width: 0; min-height: 0; }
.clip { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.display { font: var(--type-display); letter-spacing: var(--track-display); }
.headline { font: var(--type-headline); letter-spacing: var(--track-headline); }
.title { font: var(--type-title); }
.label { font: var(--type-label); }
.caption { font: var(--type-caption); color: var(--text2); }
.eyebrow { font: var(--type-eyebrow); letter-spacing: var(--track-eyebrow); text-transform: uppercase; color: var(--text2); }
.t2 { color: var(--text2); } .t3 { color: var(--text3); }

/* App icon: the app's colour, its glyph in white at half the tile */
.app-icon { display: grid; place-items: center; flex: none; color: #fff; }
.app-icon svg { width: 50%; height: 50%; }

/* Tiles: square, solid, the name at the bottom-left, a count at the bottom-right */
.tiles { display: grid; grid-auto-flow: dense; gap: var(--tile-gap); }
.tile { position: relative; overflow: hidden; color: #fff; }
.tile.s1 { grid-column: span 1; grid-row: span 1; }
.tile.s2 { grid-column: span 2; grid-row: span 1; }
.tile.s4 { grid-column: span 2; grid-row: span 2; }
.tile .g { position: absolute; left: 0; top: 0; bottom: 0; aspect-ratio: 1; display: grid; place-items: center; }
.tile .g svg { width: 38%; height: 38%; }
.tile .g.text { font-weight: 600; }
.tile .name { position: absolute; left: 8px; bottom: 6px; font: var(--type-caption); z-index: 2; }
.tile .count { position: absolute; right: 8px; bottom: 3px; font-size: 16px; font-weight: 300; z-index: 2; }
.tile .live { position: absolute; top: 10px; right: 10px; bottom: 24px; display: flex; flex-direction: column; justify-content: flex-end; z-index: 2; }
.tile .live .big { font-size: 26px; font-weight: 300; line-height: 1.05; }
.tile .live .line { font: var(--type-caption); }
.tile .live .dim { opacity: 0.75; }
.tile .photo, .tile .cover { position: absolute; inset: 0; background-size: cover; background-position: center; }
.tile .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55)); z-index: 1; }
.tile.ink { color: #15171c; }
.tile.sel::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 0 0 3px var(--accent); }

/* Buttons and fields */
.btn { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px; font: var(--type-label); color: var(--text); background: var(--raised); white-space: nowrap; }
.btn svg { color: var(--text2); }
.btn.primary { background: var(--accent); color: var(--on-accent); font-weight: 600; }
.btn.primary svg { color: var(--on-accent); }
.btn.flat { background: transparent; }
.btn.touch { height: 44px; padding: 0 20px; }
.field { display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 12px; background: var(--field); color: var(--text3); font: var(--type-label); }
.field.touch { height: 48px; padding: 0 16px; font: var(--type-body); }
.field .v { color: var(--text); }
.field .lock { color: var(--secure); }
.badge { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 8px; background: var(--accent-soft); color: var(--accent-text); font: 600 12px/1 var(--font); }
.toggle { position: relative; width: 44px; height: 22px; flex: none; background: var(--hover); }
.toggle::after { content: ""; position: absolute; left: 4px; top: 4px; width: 14px; height: 14px; background: var(--text2); }
.toggle.on { background: var(--accent); }
.toggle.on::after { left: auto; right: 4px; background: #fff; }
.slider { display: flex; align-items: center; gap: 12px; }
.slider .track, .progress { flex: 1; height: 4px; background: var(--hover); }
.slider .track i, .progress i { display: block; height: 100%; background: var(--text); }
.progress i { background: var(--accent); }

/* Pivots: the places of an app, as words; the nav pane is their Expanded form */
.pivots { display: flex; gap: 26px; white-space: nowrap; font: var(--type-headline); letter-spacing: var(--track-headline); }
.pivots span { color: var(--text3); }
.pivots span.on { color: var(--text); }
.nav { display: flex; flex-direction: column; padding: 12px 0; background: var(--pane); }
.nav .label { margin: 16px 20px 6px; }
.nav .item { position: relative; display: flex; align-items: center; gap: 12px; height: 38px; padding: 0 20px; color: var(--text2); }
.nav .item.on { background: var(--hover); color: var(--text); }
.nav .item.on::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--accent); }

/* Commands: circles with labels at the bottom on touch, a row of flat buttons with a pointer */
.cmdbar { display: flex; align-items: center; }
.cmdbar.touch { justify-content: space-around; height: 84px; padding-bottom: 20px; background: var(--bar); box-shadow: var(--shadow1); }
.cmdbar.touch .cmd { display: flex; flex-direction: column; align-items: center; gap: 6px; width: 72px; font: var(--type-caption); color: var(--text); }
.cmdbar.touch .cmd .ring { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--text); }
.cmdbar.pointer { gap: 2px; height: 50px; padding: 0 12px; background: var(--chrome); }
.cmdbar.pointer .sp { flex: 1; }

/* Lists: rich rows on touch, detail columns with a pointer */
.rows { display: flex; flex-direction: column; }
.lrow { position: relative; display: flex; align-items: center; gap: 14px; padding: 0 var(--margin); }
.lrow.rich { height: var(--row-rich); }
.lrow.detail { height: 36px; display: grid; grid-template-columns: var(--cols); gap: 0; padding: 0 22px; }
.lrow .kind { display: grid; place-items: center; flex: none; color: #fff; }
.lrow.rich .kind { width: 48px; height: 48px; }
.lrow.detail .kind { width: 22px; height: 22px; }
.lrow .thumb { flex: none; width: 48px; height: 48px; background-size: cover; background-position: center; }
.lrow .name { display: flex; align-items: center; gap: 12px; min-width: 0; }
.lrow .m { color: var(--text2); }
.lrow.sel { background: var(--accent-soft); }
.lrow.sel::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--accent); }
.lhead { display: grid; grid-template-columns: var(--cols); height: 34px; align-items: center; padding: 0 22px; color: var(--text2); font: var(--type-caption); }

/* Windows: a solid title bar, caption buttons at the right; level 2 */
.win { position: absolute; display: flex; flex-direction: column; background: var(--surface); box-shadow: var(--shadow2); overflow: hidden; }
.win.max { box-shadow: none; }
.titlebar { display: flex; align-items: center; gap: 10px; height: var(--titlebar); padding-left: 14px; background: var(--chrome); font: var(--type-label); flex: none; }
.titlebar .app-icon { width: 20px; height: 20px; }
.caption-btns { display: flex; height: 100%; margin-left: auto; }
.caption-btns span { display: grid; place-items: center; width: 46px; color: var(--text2); }
.win.blur .titlebar { color: var(--text2); }

/* The system bars */
.taskbar { position: absolute; left: 0; right: 0; bottom: 0; height: var(--taskbar); display: flex; align-items: stretch; background: var(--bar); box-shadow: var(--shadow1); z-index: 20; }
.taskbar .start { display: grid; place-items: center; width: 56px; color: var(--text); }
.taskbar .start.on { background: var(--accent); color: #fff; }
.taskbar .search { display: flex; align-items: center; gap: 10px; width: 320px; flex: none; white-space: nowrap; margin: 8px 6px; padding: 0 14px; background: var(--field); color: var(--text3); font: var(--type-label); }
.taskbar .slot { position: relative; display: grid; place-items: center; width: 56px; }
.taskbar .slot .app-icon { width: 28px; height: 28px; }
.taskbar .slot.run::after { content: ""; position: absolute; bottom: 0; left: 16px; right: 16px; height: 3px; background: var(--text3); }
.taskbar .slot.on { background: var(--hover); }
.taskbar .slot.on::after { content: ""; position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: var(--accent); }
.taskbar .tray { display: flex; align-items: center; gap: 16px; margin-left: auto; padding: 0 16px; }
.taskbar .clock { text-align: right; font: var(--type-caption); color: var(--text); line-height: 1.35; }
.status { display: flex; align-items: center; height: var(--statusbar); padding: 0 var(--margin); font: 600 14px/1 var(--font); flex: none; }
.status .icons { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.status .signal { display: flex; align-items: center; gap: 4px; }
.status .bars { display: flex; align-items: flex-end; gap: 2px; height: 10px; }
.status .bars i { width: 3px; background: currentColor; opacity: 0.35; }
.status .bars i:nth-child(1) { height: 3px; } .status .bars i:nth-child(2) { height: 5px; } .status .bars i:nth-child(3) { height: 7px; } .status .bars i:nth-child(4) { height: 9px; }
.status .bars i.on { opacity: 1; }
.status .tech { font-size: 10px; letter-spacing: 0.02em; }
.status .battery { display: flex; align-items: center; gap: 5px; }
.status .gauge { position: relative; width: 20px; height: 10px; box-shadow: inset 0 0 0 1.5px currentColor; }
.status .gauge i { position: absolute; left: 3px; top: 3px; bottom: 3px; background: currentColor; }
.navbar { position: absolute; left: 0; right: 0; bottom: var(--navbar-inset); height: var(--navbar); display: flex; padding: 0 max(0px, calc((100% - var(--navbar-width)) / 2)); background: transparent; z-index: 30; }
.navbar .nb { flex: 1; display: grid; place-items: center; min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--text); font: inherit; cursor: pointer; }
.navbar .nb:active { transform: scale(var(--motion-press)); }

/* Floating: flyouts (level 3), dialogs over a scrim (level 4), notifications */
.flyout { position: absolute; background: var(--chrome); box-shadow: var(--shadow3); }
.sheet { position: absolute; left: 0; right: 0; bottom: 0; background: var(--chrome); box-shadow: var(--shadow4); }
.scrim { position: absolute; inset: 0; background: var(--scrim); }
.dialog { position: absolute; background: var(--chrome); box-shadow: var(--shadow4); padding: 24px; }
.note { display: flex; gap: 12px; padding: 12px; background: var(--raised); }
.note .kind { display: grid; place-items: center; width: 36px; height: 36px; flex: none; color: #fff; }
.qtoggle { display: flex; flex-direction: column; justify-content: space-between; padding: 10px; background: var(--raised); font: var(--type-caption); color: var(--text); }
.qtoggle.on { background: var(--accent); color: #fff; }

/* A web page: what a site draws, never the system's style */
.page { position: relative; overflow: hidden; background: #fff; }
.page img { position: absolute; top: -83px; left: 50%; transform: translateX(-50%); height: calc(100% + 119px); }
`;

// A palette colour as its custom property (a theme may recolour it), falling back to its own value.
const color = (name) => (palette[name] ? `var(--${name}, ${palette[name]})` : name);

/** An app's icon: its glyph in white on its colour. */
export const appIcon = (app, px = 32) => {
  const a = apps[app];
  // A near-black app (Terminal) gets a faint edge, so it doesn't sink into a dark page.
  return `<span class="app-icon" style="width:${px}px;height:${px}px;background:${color(a.color)};${a.glyphColor ? `color:${a.glyphColor};` : ""}${a.ring ? "box-shadow:inset 0 0 0 1px rgba(255,255,255,0.16)" : ""}">${glyph(app, px / 2)}</span>`;
};

/**
 * A tile: `size` "s1" (1×1), "s2" (2×1) or "s4" (2×2); `app` names an app's colour and glyph, or
 * `bg` and `g` (an icon) or `text` (a letter) draw a site; `live` is { eyebrow, big, lines } shown
 * beside or over the glyph; `photo`, `cover` (an album class) fill it.
 */
export const tile = ({ size = "s1", app, bg, g, text, textStyle = "", name, count, live, photo, cover, ink = false, sel = false, glyphColor } = {}) => {
  const a = app ? apps[app] : null;
  const back = color(bg ?? a?.color ?? "steel");
  const gl = g ?? a?.glyph;
  const wide = size !== "s1";
  const fullLive = live && (photo || cover || (!gl && !text));
  let mark = "";
  if (!photo && !cover) {
    if (text) mark = `<span class="g text" style="${textStyle}">${text}</span>`;
    else if (gl && !(live && !wide)) mark = `<span class="g" style="${glyphColor || a?.glyphColor ? `color:${glyphColor ?? a.glyphColor}` : ""}">${glyph(app ?? gl, 48)}</span>`;
  }
  const media = photo ? `<div class="photo" style="background-image:url(${photo})"></div><div class="shade"></div>` : cover ? `<div class="cover ${cover}"></div><div class="shade"></div>` : "";
  const liveHtml = live
    ? `<div class="live" style="left:${fullLive || !mark ? "10px" : "50%"}">${live.eyebrow ? `<span class="line dim">${live.eyebrow}</span>` : ""}${live.big ? `<span class="big">${live.big}</span>` : ""}${(live.lines ?? []).map((l, i) => `<span class="line ${i > 0 ? "dim" : ""} clip">${l}</span>`).join("")}</div>`
    : "";
  return `<div class="tile ${size}${ink ? " ink" : ""}${sel ? " sel" : ""}" style="background:${back}">${media}${mark}${liveHtml}${name ?? a?.name ? `<span class="name">${name ?? a.name}</span>` : ""}${count != null ? `<span class="count">${count}</span>` : ""}</div>`;
};

export const pivots = (items, on = 0, extra = "") => `<div class="pivots" ${extra}>${items.map((p, i) => `<span class="${i === on ? "on" : ""}">${p}</span>`).join("")}</div>`;

/** The nav pane: `sections` [{ label?, items: [{ icon, text, on }] }]. */
export const navPane = (sections, extra = "") => `<aside class="nav" ${extra}>${sections.map((s) => `${s.label ? `<div class="label eyebrow">${s.label}</div>` : ""}${s.items.map((i) => `<div class="item${i.on ? " on" : ""}">${icon(i.icon, 17)}<span class="label">${i.text}</span></div>`).join("")}`).join("")}</aside>`;

/** Commands: on touch, circles with labels; with a pointer, flat buttons, `primary` first. */
export const commandBar = (cmds, { touch = false, trailing = [] } = {}) => touch
  ? `<div class="cmdbar touch">${cmds.slice(0, 4).map((c) => `<div class="cmd"><span class="ring">${icon(c.icon, 17)}</span>${c.text.toLowerCase()}</div>`).join("")}${cmds.length > 4 ? `<div class="cmd"><span class="ring">${icon("more", 17)}</span>more</div>` : ""}</div>`
  : `<div class="cmdbar pointer">${cmds.map((c) => button(c.text, { icon: c.icon, primary: c.primary, flat: !c.primary })).join("")}<span class="sp"></span>${trailing.map((c) => button(c.text, { icon: c.icon, flat: true })).join("")}</div>`;

export const button = (text, { icon: i, primary = false, flat = false, touch = false } = {}) =>
  `<span class="btn${primary ? " primary" : ""}${flat ? " flat" : ""}${touch ? " touch" : ""}">${i ? icon(i, 16) : ""}${text ? `<span>${text}</span>` : ""}</span>`;

export const field = ({ icon: i = "search", text = "", value = "", touch = false, trailing = "", extra = "" } = {}) =>
  `<div class="field${touch ? " touch" : ""}" ${extra}>${i ? icon(i, touch ? 18 : 15, i === "lock" ? 'class="lock"' : "") : ""}${value ? `<span class="v clip">${value}</span>` : `<span class="clip">${text}</span>`}${trailing ? `<span style="margin-left:auto;display:flex;align-items:center;gap:8px">${trailing}</span>` : ""}</div>`;

export const toggle = (on) => `<span class="toggle${on ? " on" : ""}"></span>`;
export const slider = (pct, i) => `<div class="slider">${i ? icon(i, 18) : ""}<div class="track"><i style="width:${pct}%"></i></div></div>`;
export const progress = (pct) => `<div class="progress"><i style="width:${pct}%"></i></div>`;

// What a file is: its kind's colour and icon, the same in every list.
export const kinds = {
  folder: ["amber", "folder"], disk: ["cobalt", "disk"], archive: ["violet", "archive"], pdf: ["crimson", "doc"],
  image: ["emerald", "image"], audio: ["magenta", "music"], text: ["steel", "notes"], iso: ["teal", "disk"],
};

/**
 * A row: `rich` on touch (kind square, name, a line under it), `detail` with a pointer (columns
 * from `cols`, a CSS grid template, and `cells`).
 */
export const listRow = ({ kind, thumb, name, sub, cells = [], sel = false, rich = false }) => {
  const [c, i] = kinds[kind] ?? kinds.text;
  const mark = thumb ? `<span class="thumb" style="background-image:url(${thumb})"></span>` : `<span class="kind" style="background:${color(c)}">${icon(i, rich ? 22 : 14)}</span>`;
  if (rich) return `<div class="lrow rich${sel ? " sel" : ""}">${mark}<div class="grow"><div class="clip" style="font:var(--type-body)">${name}</div><div class="caption clip">${sub}</div></div></div>`;
  const small = thumb ? `<span class="thumb" style="width:22px;height:22px;background-image:url(${thumb})"></span>` : mark;
  return `<div class="lrow detail${sel ? " sel" : ""}"><span class="name">${small}<span class="clip">${name}</span></span>${cells.map((x) => `<span class="m clip">${x}</span>`).join("")}</div>`;
};

export const listHead = (cells) => `<div class="lhead">${cells.map((c) => `<span>${c}</span>`).join("")}</div>`;

const minimize = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 12h14"/></svg>`;
const maximize = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="5" y="5" width="14" height="14"/></svg>`;
const restore = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="7" y="4" width="13" height="13"/><path d="M4 8v12h12"/></svg>`;
export const captionButtons = (max = false) => `<div class="caption-btns"><span>${minimize}</span><span>${max ? restore : maximize}</span><span>${icon("x", 15)}</span></div>`;

/** A window: `box` [x, y, w, h]; `titlebar` replaces the plain one (the browser's tabs). */
export const window = ({ app, title, box, body, max = false, blur = false, titlebar }) => {
  const [x, y, w, h] = box;
  return `<section class="win${max ? " max" : ""}${blur ? " blur" : ""}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${titlebar ?? `<div class="titlebar">${appIcon(app, 20)}<span>${title ?? apps[app].name}</span>${captionButtons(max)}</div>`}${body}</section>`;
};

/** The taskbar: `running` and `on` name apps; `startOn` lights the Start button. */
export const taskbar = ({ pinned = ["browser", "files", "music", "settings"], running = [], on = "", startOn = false, blocked = 12, date = "21/11/2026", time = "14:32" } = {}) =>
  `<nav class="taskbar"><span class="start${startOn ? " on" : ""}">${icon("grid", 21)}</span><span class="search">${icon("search", 16)}Search apps, files and the web</span>${pinned.map((a) => `<span class="slot${a === on ? " on" : running.includes(a) ? " run" : ""}">${appIcon(a, 28)}</span>`).join("")}<div class="tray"><span class="badge" style="background:none;color:var(--text2)">${icon("shield", 15)}${blocked}</span>${icon("wifi", 17)}${icon("volume", 17)}${icon("battery", 17)}<span class="clock">${time}<br>${date}</span>${icon("bell", 17)}</div></nav>`;

// The phone's status bar as the shell draws it: the time (HH:MM), then the mobile signal (bars and
// the network type; none without a modem), Wi-Fi, the moon for Do not disturb, the battery's percentage
// and gauge.
export const statusBar = ({ time = "14:32", style = "", signal = 3, tech = "4G", wifi = true, dnd = false, battery = 82 } = {}) =>
  `<div class="status" style="${style}"><span>${time}</span><span class="icons">${signal === null ? "" : `<span class="signal"><span class="bars">${[0, 1, 2, 3].map((i) => `<i${i < signal ? ' class="on"' : ""}></i>`).join("")}</span><span class="tech">${tech}</span></span>`}${wifi ? icon("wifi", 16) : ""}${dnd ? icon("moon", 15) : ""}<span class="battery">${battery}%<span class="gauge"><i style="width:${Math.round((battery / 100) * 14)}px"></i></span></span></span></div>`;
// The phone's bar: Back on the left (held, the switcher), the mustache in the middle (Start; tapped
// twice, the switcher), Search on the right. With the keyboard up, Back closes it.
export const navbar = ({ keyboard = false } = {}) => `<nav class="navbar" aria-label="Navigation"><button type="button" class="nb" aria-label="Back">${keyboard ? `<span style="color:var(--accent)">${icon("navDown", 22)}</span>` : icon("navBack", 22)}</button><button type="button" class="nb" aria-label="Start">${icon("navMustache", 30)}</button><button type="button" class="nb" aria-label="Search">${icon("search", 22)}</button></nav>`;

export const notification = ({ kind = "steel", i = "bell", title, sub, extra = "" }) =>
  `<div class="note" ${extra}><span class="kind" style="background:${color(kind)}">${icon(i, 17)}</span><div class="grow"><div class="label">${title}</div><div class="caption">${sub}</div></div></div>`;

export const quickToggle = ({ i, text, on = false }) => `<div class="qtoggle${on ? " on" : ""}">${icon(i, 20)}<span>${text}</span></div>`;

/** A board: one HTML document at its size, the tokens and the kit inlined. */
export const board = ({ title, tokensCss, body, bodyClass = "", css = "" }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
${tokensCss}
${kitCss}
${css}
</style>
</head>
<body class="${bodyClass}">
${body}
</body>
</html>
`;
