/**
 * @file Dark glass's tiles as windows onto one picture, kept in place by the page itself: it measures
 * each pictured tile and places the background at the same spot on screen through the `--carlos-wp-size`
 * and `--carlos-wp-pos` properties themes.css reads. The arithmetic is in lib/backdrop.js. Start and the
 * lock screen call `attachBackdrop(this)` when they connect: it follows the appearance's tile style
 * and background and the screen's size.
 */
import { appUrl } from "@lightstart/app";
import { effect } from "@lightstart/light/signals";
import appearance from "../controllers/appearance.js";
import system from "../controllers/system.js";
import { backgroundFile } from "../lib/appearance.js";
import { backdropPlacement } from "../lib/backdrop.js";

/** @typedef {{ width: number, height: number, zoom: number }} Viewport */
/**
 * @typedef {object} BackdropSource
 * @property {() => boolean} active whether dark glass at a phone's size wants the slices
 * @property {() => string} imageUrl the background's address
 * @property {() => Viewport} viewport the screen in the page's own pixels, and the phone's zoom
 */

const PICTURED = '.tile:not([data-role="content"]), .lock-tile:not([data-role="content"]), .today-strip, .tile:not([data-role="content"]) .face, .dock4 .sq[data-role="door"]';

/**
 * Keeps every pictured tile under `root` on its slice of the background while `source.active()`
 * holds. A tile is measured only once nothing in the page is moving (a finite animation still
 * running anywhere, such as Start arriving after an unlock, would give a passing box), and again
 * whenever an animation or a transition ends, the tiles change or the size does; `schedule` asks for
 * a new measure (the theme, the background or the size changed), `stop` ends it.
 * @param {HTMLElement} root
 * @param {BackdropSource} source
 * @returns {{ schedule: () => void, stop: () => void }}
 */
export const watchBackdrop = (root, source) => {
  let frame = 0;
  /** @type {HTMLImageElement | null} */
  let image = null;
  let loadedUrl = "";
  /** @type {{ width: number, height: number } | null} */
  let natural = null;
  let painted = false;
  let stopped = false;

  const schedule = () => {
    if (frame === 0 && !stopped) frame = requestAnimationFrame(align);
  };

  const loadImage = () => {
    const wanted = source.imageUrl();
    if (image !== null && loadedUrl === wanted) return;
    loadedUrl = wanted;
    natural = null;
    const next = new Image();
    image = next;
    next.addEventListener("load", () => {
      if (image !== next || next.naturalWidth === 0 || next.naturalHeight === 0) return;
      natural = { width: next.naturalWidth, height: next.naturalHeight };
      schedule();
    });
    next.src = wanted;
  };

  const clear = () => {
    if (!painted) return;
    for (const node of root.querySelectorAll(PICTURED)) {
      const style = /** @type {HTMLElement} */ (node).style;
      style.removeProperty("--carlos-wp-size");
      style.removeProperty("--carlos-wp-pos");
    }
    painted = false;
  };

  function align() {
    frame = 0;
    if (!source.active()) {
      clear();
      return;
    }
    if (root.hidden) return;
    loadImage();
    if (natural === null) return;
    const nodes = /** @type {HTMLElement[]} */ ([...root.querySelectorAll(PICTURED)]);
    const moving = document.getAnimations().filter((animation) => animation.playState === "running" && Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)));
    if (moving.length > 0) {
      void Promise.allSettled(moving.map((animation) => animation.finished)).then(schedule);
      return;
    }
    const view = source.viewport();
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      const placement = backdropPlacement(natural.width, natural.height, view.width, view.height, rect.left / view.zoom, rect.top / view.zoom);
      node.style.setProperty("--carlos-wp-size", placement.size);
      node.style.setProperty("--carlos-wp-pos", placement.position);
    }
    painted = true;
  }

  const resized = new ResizeObserver(schedule);
  resized.observe(root);
  const changed = new MutationObserver(schedule);
  changed.observe(root, { attributes: true, attributeFilter: ["hidden"], childList: true, subtree: true, characterData: true });
  window.addEventListener("resize", schedule);
  document.addEventListener("transitionend", schedule, true);
  document.addEventListener("animationend", schedule, true);
  document.fonts.addEventListener("loadingdone", schedule);
  void document.fonts.ready.then(schedule);
  schedule();

  return {
    schedule,
    stop: () => {
      stopped = true;
      if (frame !== 0) cancelAnimationFrame(frame);
      resized.disconnect();
      changed.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("transitionend", schedule, true);
      document.removeEventListener("animationend", schedule, true);
      document.fonts.removeEventListener("loadingdone", schedule);
    },
  };
};

/**
 * Dark glass's slices under `element`, kept while the tiles are dark at a phone's size.
 * @param {HTMLElement} element
 * @returns {() => void} the teardown
 */
export const attachBackdrop = (element) => {
  const watcher = watchBackdrop(element, {
    active: () => appearance.tiles.value === "dark" && system.size.value === "compact",
    imageUrl: () => appUrl("/assets/wallpapers/" + backgroundFile(appearance.background.value)),
    viewport: () => system.viewport(),
  });
  const follow = effect(() => {
    void appearance.tiles.value;
    void appearance.background.value;
    void system.size.value;
    watcher.schedule();
  });
  return () => {
    follow.dispose();
    watcher.stop();
  };
};
