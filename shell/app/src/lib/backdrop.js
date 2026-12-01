/**
 * @file Dark glass's tiles as windows onto one picture. Dark glass has no wallpaper behind Start (the
 * page paints #05070d there), so every tile but a content one carries the background itself, and
 * each must show its own slice of it, lined up with the screen. A fixed background would do that,
 * but Start's pages are transformed, which makes Chromium treat fixed as scroll; so the watcher
 * measures each tile and places the picture at the same spot on screen, through the `--wp-size` and
 * `--wp-pos` properties themes.css reads.
 */

/** @typedef {{ size: string, position: string }} Placement */
/** @typedef {{ width: number, height: number, zoom: number }} Viewport */
/**
 * @typedef {object} BackdropSource
 * @property {() => boolean} active whether dark glass at a phone's size wants the slices
 * @property {() => string} imageUrl the background's address
 * @property {() => Viewport} viewport the screen in the page's own pixels, and the phone's zoom
 */

/**
 * Where a picture of `iw` by `ih` covering a `vw` by `vh` viewport, centred as CSS's cover draws it,
 * lies for a tile whose top left corner is at (`left`, `top`): the size it scales to, and its offset
 * from the tile.
 * @param {number} iw
 * @param {number} ih
 * @param {number} vw
 * @param {number} vh
 * @param {number} left
 * @param {number} top
 * @returns {Placement}
 */
export const backdropPlacement = (iw, ih, vw, vh, left, top) => {
  const scale = Math.max(vw / iw, vh / ih);
  const sw = iw * scale;
  const sh = ih * scale;
  const ox = (vw - sw) / 2;
  const oy = (vh - sh) / 2;
  return { size: sw + "px " + sh + "px", position: (ox - left) + "px " + (oy - top) + "px" };
};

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
      style.removeProperty("--wp-size");
      style.removeProperty("--wp-pos");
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
      node.style.setProperty("--wp-size", placement.size);
      node.style.setProperty("--wp-pos", placement.position);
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
