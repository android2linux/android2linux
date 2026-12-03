/**
 * @file On a phone the bars follow the app in front by what it declares, never by what is on the
 * screen (design/GUIDELINES.md, The bars take the app's colour). A shell app's ground is its root's
 * background as its styles set it; the status bar takes its `--app-top` or else that ground, and
 * under the navigation bar the app runs on to the edge behind a scrim of its `--app-end` or else
 * that ground. An installed site's status bar takes its colour (styles/site.css) and the site ends
 * above the bar on a dark band, since its own bottom bar would sit under the buttons. An app whose
 * content says `data-statusbar="clear"` (the camera, a photo) keeps both bars clear with light icons.
 * The bars' text and icons stay in the theme's ink. `<html data-front>` says which: "app", "site", "clear", or none.
 */

const TRANSPARENT = new Set(["transparent", "rgba(0, 0, 0, 0)"]);
const DARK_TEXT = "#14161c";
const LIGHT_TEXT = "#ffffff";

/**
 * Relative luminance of a `#rrggbb`, `#rgb` or `rgb()` colour, 0 to 1.
 * @param {string} colour
 */
export const luminance = (colour) => {
  const text = colour.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  const parts = hex !== null
    ? (hex[1].length === 3 ? [...hex[1]].map((c) => c + c) : [0, 2, 4].map((at) => hex[1].slice(at, at + 2))).map((part) => parseInt(part, 16))
    : (text.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  if (parts.length < 3) return 0;
  const [r, g, b] = parts.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The text that reads better on a colour: dark or white, by which contrasts more with it (Hacker
 * News' orange takes dark, cobalt white).
 * @param {string} colour
 */
export const textFor = (colour) => {
  const light = luminance(colour) + 0.05;
  return light / (luminance(DARK_TEXT) + 0.05) > 1.05 / light ? DARK_TEXT : LIGHT_TEXT;
};

/**
 * What the bars do for the app in front: `top` the status bar's colour and `end` the scrim's when
 * the app declares one (`--app-top`, `--app-end`) or sets its root's background, else "".
 * @param {HTMLElement | null} content the front app's `.win-content` on a phone, else null
 * @returns {{ front: "" | "app" | "site" | "clear", top: string, end: string }}
 */
export const barsOf = (content) => {
  if (content === null) return { front: "", top: "", end: "" };
  if (content.dataset.statusbar === "clear" || content.querySelector("[data-statusbar=clear]") !== null) return { front: "clear", top: "", end: "" };
  if (content.closest('.fwin[data-app^="app:"]') !== null) return { front: "site", top: "", end: "" };
  const view = content.firstElementChild;
  let ground = "";
  for (const node of [view, view?.firstElementChild ?? null]) {
    if (node === null) continue;
    const background = getComputedStyle(node).backgroundColor;
    if (!TRANSPARENT.has(background)) {
      ground = background;
      break;
    }
  }
  const style = getComputedStyle(view?.firstElementChild ?? view ?? content);
  const declared = (/** @type {string} */ name) => style.getPropertyValue(name).trim();
  return { front: "app", top: declared("--app-top") || ground, end: declared("--app-end") || ground };
};

/**
 * @param {{ root: HTMLElement, content: () => HTMLElement | null }} options `content` answers the front app's `.win-content` on a phone, else null
 * @returns {{ schedule: () => void, dispose: () => void }}
 */
export const attachBars = ({ root, content }) => {
  const html = document.documentElement;
  let frame = 0;
  /**
   * @param {string} name
   * @param {string} value
   */
  const set = (name, value) => {
    if (html.style.getPropertyValue(name) === value) return;
    if (value.length > 0) html.style.setProperty(name, value);
    else html.style.removeProperty(name);
  };
  const declare = () => {
    frame = 0;
    const { front, top, end } = barsOf(content());
    if (front === "") delete html.dataset.front;
    else if (html.dataset.front !== front) html.dataset.front = front;
    set("--status-bg", front === "clear" ? "transparent" : front === "app" ? top || "var(--ground)" : "");
    set("--status-fg", front === "clear" ? LIGHT_TEXT : "");
    set("--nav-scrim", front === "app" ? end : "");
  };
  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(declare);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "data-statusbar", "data-view"] });
  schedule();
  return {
    schedule,
    dispose: () => {
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
      delete html.dataset.front;
      for (const name of ["--status-bg", "--status-fg", "--nav-scrim"]) set(name, "");
    },
  };
};
