/**
 * @file On a phone the status bar and the navigation bar take the colours of the app in front: the
 * bar's background is the colour at the app's top, its text dark or light by that colour's
 * luminance, and the navigation's icons read the colour above its clear edge. An app whose content
 * says `data-statusbar="clear"` keeps a transparent bar with light text. Sampled at most once a frame.
 */

const TRANSPARENT = new Set(["transparent", "rgba(0, 0, 0, 0)"]);
const DARK_TEXT = "#14161c";
const LIGHT_TEXT = "#ffffff";

/**
 * The colour at a point of the app in front: the first thing there that belongs to the app (never
 * the bars over it, whose icons are painted in the colour this sets: reading them flipped the bar's
 * icons between dark and light every frame on the phone, where the page's zoom shifts the point
 * onto the navigation bar), then up through its ancestors to the app's own edge.
 * @param {number} x
 * @param {number} y
 * @param {Element} stop
 */
const colourAt = (x, y, stop) => {
  const inApp = document.elementsFromPoint(x, y).find((node) => node !== stop && stop.contains(node)) ?? null;
  for (let node = inApp; node !== null && node !== stop; node = node.parentElement) {
    const background = getComputedStyle(node).backgroundColor;
    if (!TRANSPARENT.has(background)) return background;
  }
  return "";
};

/**
 * Relative luminance of an rgb() colour, 0 to 1.
 * @param {string} colour
 */
export const luminance = (colour) => {
  const parts = colour.match(/[\d.]+/g);
  if (parts === null || parts.length < 3) return 0;
  const [r, g, b] = parts.slice(0, 3).map((value) => {
    const c = Number(value) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** @param {string} colour */
export const textFor = (colour) => (luminance(colour) > 0.45 ? DARK_TEXT : LIGHT_TEXT);

/**
 * @param {{ root: HTMLElement, content: () => HTMLElement | null }} options `content` answers the front app's `.win-content` on a phone, else null
 * @returns {{ schedule: () => void, dispose: () => void }}
 */
export const attachBlend = ({ root, content }) => {
  const style = document.documentElement.style;
  let frame = 0;
  /**
   * @param {CSSStyleDeclaration} target
   * @param {string} name
   * @param {string} value
   */
  const set = (target, name, value) => {
    if (target.getPropertyValue(name) === value) return;
    if (value.length > 0) target.setProperty(name, value);
    else target.removeProperty(name);
  };
  const sample = () => {
    frame = 0;
    const front = content();
    if (front === null) {
      for (const name of ["--status-bg", "--status-fg", "--nav-fg"]) set(style, name, "");
      return;
    }
    if (front.dataset.statusbar === "clear" || front.querySelector("[data-statusbar=clear]") !== null) {
      set(style, "--status-bg", "transparent");
      set(style, "--status-fg", LIGHT_TEXT);
      set(style, "--nav-fg", LIGHT_TEXT);
      return;
    }
    const rect = front.getBoundingClientRect();
    const clear = parseFloat(getComputedStyle(front).paddingBottom) || 0;
    const middle = rect.left + rect.width / 2;
    const bottom = colourAt(middle, rect.bottom - clear - 2, front);
    const top = colourAt(middle, rect.top + 2, front);
    set(front.style, "--blend", bottom);
    set(style, "--nav-fg", bottom.length > 0 ? textFor(bottom) : "");
    set(style, "--status-bg", top);
    set(style, "--status-fg", top.length > 0 ? textFor(top) : "");
  };
  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(sample);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
  window.addEventListener("resize", schedule);
  schedule();
  return {
    schedule,
    dispose: () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
    },
  };
};
