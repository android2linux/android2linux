/**
 * @file On a phone the bars follow the app in front by what it declares, never by what is on the
 * screen (design/GUIDELINES.md, The bars take the app's colour). A shell app's ground is its root's
 * background as its styles set it; the status bar takes its `--carlos-app-top` or else that ground, and
 * under the navigation bar the app runs on to the edge behind a scrim of its `--carlos-app-end` or else
 * that ground. An installed site's status bar takes its colour (styles/site.css) and the site ends
 * above the bar on a dark band, since its own bottom bar would sit under the buttons. An app whose
 * content says `data-statusbar="clear"` (the camera, a photo) keeps both bars clear with light icons.
 * The bars' text and icons stay in the theme's ink. `<html data-front>` says which: "app", "site", "clear", or none.
 */
import { LIGHT_TEXT } from "../lib/bars.js";

const TRANSPARENT = new Set(["transparent", "rgba(0, 0, 0, 0)"]);

/**
 * What the bars do for the app in front: `top` the status bar's colour and `end` the scrim's when
 * the app declares one (`--carlos-app-top`, `--carlos-app-end`) or sets its root's background, else "".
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
  return { front: "app", top: declared("--carlos-app-top") || ground, end: declared("--carlos-app-end") || ground };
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
    set("--carlos-status-bg", front === "clear" ? "transparent" : front === "app" ? top || "var(--canvas-background)" : "");
    set("--carlos-status-fg", front === "clear" ? LIGHT_TEXT : "");
    set("--carlos-nav-scrim", front === "app" ? end : "");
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
      for (const name of ["--carlos-status-bg", "--carlos-status-fg", "--carlos-nav-scrim"]) set(name, "");
    },
  };
};
