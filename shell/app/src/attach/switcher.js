/**
 * @file The app switcher's cards (phone only): the open apps' own windows, scaled into two columns
 * in the order they were last used, each with a head (icon, name, close) on an invisible hit layer
 * above it. A tap goes to that app (it grows from its card to the screen), a swipe up or the close
 * button throws it away, a tap outside goes back to the latest; Home lets every card fall back and
 * fade over Start. The windows stay where they are in the page: only their transforms change.
 */
import { animate, stagger } from "./motion.js";

const HEAD = 40;
const GAP = 12;
const SWIPE_CLOSE = 0.35;

/** @param {number} value */
const px = (value) => Math.round(value * 100) / 100 + "px";

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} CardBox
 * @typedef {{ id: string, window: HTMLElement, hit: HTMLElement, box: CardBox }} Card
 * @typedef {{
 *   element: HTMLElement,
 *   area: () => HTMLElement,
 *   frameOf: (id: string) => HTMLElement | null,
 *   ordered: () => string[],
 *   focused: () => string | null,
 *   appName: (id: string) => string,
 *   appIcon: (id: string) => string,
 *   appIconView?: (id: string) => { image: string, glyph: string, text: string, color: string, ink: boolean } | null,
 *   focus: (id: string) => void,
 *   close: (id: string) => void,
 *   openCount: () => number,
 * }} SwitcherDeps
 */

/**
 * @param {SwitcherDeps} deps
 */
export const attachSwitcher = (deps) => {
  const { element } = deps;
  let shown = false;
  /** @type {Promise<void> | null} */
  let closing = null;
  /** @type {Card[]} */
  let cards = [];

  const hits = document.createElement("div");
  hits.className = "switcher-hits";
  hits.hidden = true;
  document.body.append(hits);

  /** @param {number} count */
  const layout = (count) => {
    const area = deps.area().getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--layout-margin")) || 16;
    const width = (area.width - 2 * margin - GAP) / 2;
    const scale = width / area.width;
    const height = area.height * scale;
    /** @type {CardBox[]} */
    const boxes = [];
    for (let i = 0; i < count; i += 1)
      boxes.push({ x: margin + (i % 2) * (width + GAP), y: margin + HEAD + Math.floor(i / 2) * (HEAD + height + GAP), w: width, h: height });
    return { boxes, scale, rows: Math.ceil(count / 2), height, margin };
  };

  /**
   * @param {CardBox} box
   * @param {number} scale
   * @param {number} [lift]
   */
  const transformFor = (box, scale, lift = 0) => "translate(" + px(box.x) + ", " + px(box.y - element.scrollTop + lift) + ") scale(" + scale + ")";

  /** @param {Card} card */
  const placeHit = (card) => {
    card.hit.style.transform = "translate(" + px(card.box.x) + ", " + px(card.box.y - HEAD - element.scrollTop) + ")";
    card.hit.style.width = px(card.box.w);
    card.hit.style.height = px(card.box.h + HEAD);
  };

  /** @param {string} id */
  const hitFor = (id) => {
    const name = deps.appName(id);
    const hit = document.createElement("div");
    hit.className = "switcher-card";
    hit.setAttribute("role", "button");
    hit.setAttribute("aria-label", name);
    hit.tabIndex = 0;
    const head = document.createElement("div");
    head.className = "switcher-card-head";
    const icon = document.createElement("span");
    icon.className = "app-icon small " + deps.appIcon(id);
    const view = deps.appIconView?.(id) ?? null;
    if (view !== null && (view.image.length > 0 || view.glyph.length > 0 || view.text.length > 0)) {
      if (view.color.length > 0) icon.style.background = view.color;
      icon.style.color = view.ink ? "#15171c" : "#fff";
      if (view.image.length > 0) {
        const image = document.createElement("img");
        image.src = view.image;
        image.alt = "";
        icon.append(image);
      } else if (view.glyph.length > 0) {
        const glyph = document.createElement("lc-icon");
        glyph.setAttribute("name", "os-" + view.glyph);
        icon.append(glyph);
      } else icon.textContent = view.text;
    } else {
      const glyph = document.createElement("lc-icon");
      glyph.setAttribute("name", "os-app-" + deps.appIcon(id));
      icon.append(glyph);
    }
    const label = document.createElement("span");
    label.className = "switcher-card-name";
    label.textContent = name;
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "switcher-card-close";
    closeButton.setAttribute("aria-label", "Close " + name);
    closeButton.textContent = "×";
    closeButton.addEventListener("click", (event) => {
      event.stopPropagation();
      throwAway(id, 0);
    });
    head.append(icon, label, closeButton);
    hit.append(head);
    return hit;
  };

  /** @param {Card} card */
  const followSwipes = (card) => {
    /** @type {{ id: number, y: number, moved: boolean, lastY: number, lastT: number, velocity: number } | null} */
    let start = null;
    card.hit.addEventListener("pointerdown", (event) => {
      if (event.target instanceof Element && event.target.closest(".switcher-card-close") !== null) return;
      start = { id: event.pointerId, y: event.clientY, moved: false, lastY: event.clientY, lastT: event.timeStamp, velocity: 0 };
      card.hit.setPointerCapture(event.pointerId);
    });
    card.hit.addEventListener("pointermove", (event) => {
      if (start === null || event.pointerId !== start.id) return;
      const rise = Math.max(0, start.y - event.clientY);
      if (rise > 6) start.moved = true;
      start.velocity = (start.lastY - event.clientY) / Math.max(1, event.timeStamp - start.lastT);
      start.lastY = event.clientY;
      start.lastT = event.timeStamp;
      if (!start.moved) return;
      card.window.style.transform = transformFor(card.box, layout(cards.length).scale, -rise);
      card.hit.style.transform = "translate(" + px(card.box.x) + ", " + px(card.box.y - HEAD - element.scrollTop - rise) + ")";
      card.window.style.opacity = String(1 - Math.min(0.6, rise / (card.box.h * 1.5)));
    });
    /** @param {PointerEvent} event */
    const end = (event) => {
      if (start === null || event.pointerId !== start.id) return;
      const begun = start;
      start = null;
      if (!begun.moved) {
        if (event.type === "pointerup") void close({ to: card.id });
        return;
      }
      const rise = Math.max(0, begun.y - event.clientY);
      if (event.type === "pointerup" && (rise > card.box.h * SWIPE_CLOSE || begun.velocity > 0.8)) {
        throwAway(card.id, rise);
        return;
      }
      const from = card.window.style.transform;
      const faded = card.window.style.opacity || "1";
      card.window.style.transform = transformFor(card.box, layout(cards.length).scale);
      card.window.style.opacity = "1";
      animate(card.window, [{ transform: from, opacity: faded }, { transform: card.window.style.transform, opacity: 1 }], { easing: "spring:snappy", fill: "backwards" });
      placeHit(card);
    };
    card.hit.addEventListener("pointerup", end);
    card.hit.addEventListener("pointercancel", end);
  };

  /**
   * @param {Card} card
   * @param {boolean} on
   */
  const reveal = (card, on) => card.window.classList.toggle("switcher-shown", on);

  const render = () => {
    const ids = deps.ordered().filter((id) => deps.frameOf(id) !== null);
    hits.replaceChildren();
    for (const card of cards) reveal(card, false);
    if (ids.length === 0) {
      cards = [];
      const empty = document.createElement("p");
      empty.className = "switcher-empty";
      empty.textContent = "No apps open";
      element.replaceChildren(empty);
      return;
    }
    const { boxes, scale, rows, height, margin } = layout(ids.length);
    const spacer = document.createElement("div");
    spacer.className = "switcher-spacer";
    spacer.style.height = px(margin * 2 + rows * (HEAD + height + GAP));
    element.replaceChildren(spacer);
    cards = ids.map((id, index) => {
      const window = /** @type {HTMLElement} */ (deps.frameOf(id));
      const card = { id, window, hit: hitFor(id), box: boxes[index] };
      reveal(card, true);
      window.style.transformOrigin = "0 0";
      window.style.transform = transformFor(card.box, scale);
      placeHit(card);
      followSwipes(card);
      hits.append(card.hit);
      return card;
    });
  };

  const onScroll = () => {
    if (!shown) return;
    const { scale } = layout(cards.length);
    for (const card of cards) {
      card.window.style.transform = transformFor(card.box, scale);
      placeHit(card);
    }
  };
  element.addEventListener("scroll", onScroll, { passive: true });

  const open = () => {
    if (shown || closing !== null) return;
    const frontId = deps.focused();
    shown = true;
    element.hidden = false;
    hits.hidden = false;
    document.body.classList.add("switching");
    element.scrollTop = 0;
    render();
    if (cards.length === 0) return;
    animate(element, [{ opacity: 0 }, { opacity: 1 }], { duration: "enter", easing: "ease" });
    let rising = 0;
    for (const card of cards) {
      const to = card.window.style.transform;
      if (card.id === frontId) animate(card.window, [{ transform: "translate(0px, 0px) scale(1)" }, { transform: to }], { easing: "spring:smooth", fill: "backwards" });
      else animate(card.window, [{ transform: to + " translateY(120px)", opacity: 0 }, { transform: to, opacity: 1 }], { easing: "spring:smooth", delay: 40 + rising++ * 20, fill: "backwards" });
    }
    stagger(cards.map((card) => /** @type {Element} */ (card.hit.firstElementChild)), [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: "enter", delay: 80 });
  };

  const tidy = () => {
    for (const card of cards) {
      reveal(card, false);
      card.window.style.transform = "";
      card.window.style.transformOrigin = "";
      card.window.style.opacity = "";
      for (const animation of card.window.getAnimations()) animation.cancel();
    }
    cards = [];
    hits.replaceChildren();
    hits.hidden = true;
    element.hidden = true;
    element.replaceChildren();
    document.body.classList.remove("switching");
  };

  /**
   * Put the switcher away: `to` an app, back to the most recent one when none is named, or `home`.
   * @param {{ to?: string | null, home?: boolean }} [options]
   * @returns {Promise<void>}
   */
  const close = ({ to = null, home = false } = {}) => {
    if (!shown) return closing ?? Promise.resolve();
    shown = false;
    const chosen = home ? null : cards.find((card) => card.id === to) ?? cards[0] ?? null;
    if (chosen !== null) deps.focus(chosen.id);
    const moves = [animate(element, [{ opacity: 1 }, { opacity: 0 }], { duration: "leave", easing: "ease-in" })];
    for (const card of cards) {
      const from = card.window.style.transform;
      if (card === chosen) {
        card.window.style.transform = "translate(0px, 0px) scale(1)";
        moves.push(animate(card.window, [{ transform: from }, { transform: "translate(0px, 0px) scale(1)" }], { easing: "spring:smooth" }));
      } else moves.push(animate(card.window, [{ transform: from, opacity: 1 }, { transform: from + " translateY(40px)", opacity: 0 }], { duration: "leave", easing: "ease-in" }));
      moves.push(animate(card.hit, [{ opacity: 1 }, { opacity: 0 }], { duration: "leave", easing: "ease-in" }));
    }
    closing = Promise.all(moves.map((move) => move.finished.catch(() => null))).then(() => {
      closing = null;
      tidy();
    });
    return closing;
  };

  /**
   * @param {string} id
   * @param {number} rise
   */
  const throwAway = (id, rise) => {
    const card = cards.find((entry) => entry.id === id);
    if (card === undefined) return;
    const { scale } = layout(cards.length);
    const from = transformFor(card.box, scale, -rise);
    const gone = transformFor(card.box, scale, -(card.box.y + card.box.h + 40));
    const out = animate(card.window, [{ transform: from, opacity: card.window.style.opacity || 1 }, { transform: gone, opacity: 0 }], { duration: "leave", easing: "ease-in" });
    animate(card.hit, [{ opacity: 1 }, { opacity: 0 }], { duration: "leave", easing: "ease-in" });
    out.finished.then(() => {
      const before = new Map(cards.filter((entry) => entry !== card).map((entry) => [entry.id, entry.window.style.transform]));
      reveal(card, false);
      card.window.style.transform = "";
      card.window.style.opacity = "";
      out.cancel();
      deps.close(id);
      if (!shown) return;
      if (deps.openCount() === 0) {
        void close({ home: true });
        return;
      }
      requestAnimationFrame(() => {
        render();
        for (const entry of cards) {
          const was = before.get(entry.id);
          if (was !== undefined && was !== entry.window.style.transform)
            animate(entry.window, [{ transform: was }, { transform: entry.window.style.transform }], { easing: "spring:snappy", fill: "backwards" });
        }
      });
    }, () => {});
  };

  const onClick = () => {
    if (shown) void close();
  };
  element.addEventListener("click", onClick);

  return {
    open,
    close,
    isOpen: () => shown,
    dispose: () => {
      element.removeEventListener("scroll", onScroll);
      element.removeEventListener("click", onClick);
      hits.remove();
    },
  };
};
