/**
 * @file A window's drag and resize, attached to a frame the windows view draws. The title bar
 * drags the window and the right edge, the bottom edge and the corner resize it (the pointer is
 * captured, so a fast drag does not leave the bar); a maximised window takes neither. Every move
 * reports the new rectangle to `onPlace`, which the view writes into the windows controller, and
 * the returned function takes the listeners away. Double-click to maximise is attached only when
 * `onMaximize` is given, so a view that already handles it does not get two toggles.
 */

import { dragPlace, resizeSize } from "../lib/desktop.js";

/**
 * @typedef {{
 *   area?: () => { width: number, height: number },
 *   isMaximized?: () => boolean,
 *   onPlace: (rect: { x?: number, y?: number, width?: number, height?: number }) => void,
 *   onMaximize?: () => void,
 * }} DragOptions
 */

/** @param {EventTarget | null} target */
const isControl = (target) =>
  target instanceof Element && target.closest(".caption, .tab, .tab-close, button, input") !== null;

/**
 * Wires a window frame's title bar and resize handles; answers the function that unwires them.
 * @param {HTMLElement} frame
 * @param {DragOptions} options
 * @returns {() => void}
 */
export const attachWindowDrag = (frame, options) => {
  const bar = /** @type {HTMLElement | null} */ (frame.querySelector(".titlebar"));
  const right = /** @type {HTMLElement | null} */ (frame.querySelector(".rz-r"));
  const bottom = /** @type {HTMLElement | null} */ (frame.querySelector(".rz-b"));
  const corner = /** @type {HTMLElement | null} */ (frame.querySelector(".rz-br"));

  /** @returns {{ width: number, height: number }} */
  const area = () => {
    if (options.area !== undefined) return options.area();
    const root = frame.parentElement;
    return { width: root === null ? frame.clientWidth : root.clientWidth, height: root === null ? frame.clientHeight : root.clientHeight };
  };
  /** @returns {boolean} */
  const maximized = () => options.isMaximized?.() === true;

  /** @type {(() => void) | null} */
  let active = null;
  /** @type {Array<() => void>} */
  const attached = [];

  /**
   * @param {HTMLElement} target
   * @param {string} type
   * @param {EventListener} fn
   */
  const listen = (target, type, fn) => {
    target.addEventListener(type, fn);
    attached.push(() => target.removeEventListener(type, fn));
  };

  /**
   * @param {HTMLElement} target
   * @param {PointerEvent} event
   * @param {(move: PointerEvent) => void} move
   */
  const track = (target, event, move) => {
    const id = event.pointerId;
    target.setPointerCapture(id);
    document.body.classList.add("dragging");
    /** @param {Event} upEvent */
    const up = (upEvent) => {
      if (!(upEvent instanceof PointerEvent) || upEvent.pointerId !== id) return;
      stop();
    };
    /** @param {Event} moveEvent */
    const moved = (moveEvent) => {
      if (!(moveEvent instanceof PointerEvent) || moveEvent.pointerId !== id) return;
      move(moveEvent);
    };
    const stop = () => {
      target.removeEventListener("pointermove", moved);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
      document.body.classList.remove("dragging");
      active = null;
    };
    target.addEventListener("pointermove", moved);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
    active = stop;
  };

  /** @param {PointerEvent} event */
  const drag = (event) => {
    if (event.button !== 0 || isControl(event.target) || maximized()) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const start = { x: frame.offsetLeft, y: frame.offsetTop };
    const size = area();
    const target = /** @type {HTMLElement} */ (event.currentTarget);
    track(target, event, (move) => {
      const place = dragPlace(start, move.clientX - startX, move.clientY - startY, size);
      options.onPlace({ x: place.x, y: place.y });
    });
  };

  /**
   * @param {"r" | "b" | "br"} edge
   * @param {PointerEvent} event
   */
  const resize = (edge, event) => {
    if (event.button !== 0 || maximized()) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const start = { width: frame.offsetWidth, height: frame.offsetHeight };
    const origin = { x: frame.offsetLeft, y: frame.offsetTop };
    const size = area();
    const target = /** @type {HTMLElement} */ (event.currentTarget);
    track(target, event, (move) => {
      const next = resizeSize(start, move.clientX - startX, move.clientY - startY, edge, size, origin);
      options.onPlace({ width: next.width, height: next.height });
    });
  };

  if (bar !== null) {
    listen(bar, "pointerdown", /** @type {EventListener} */ (drag));
    if (options.onMaximize !== undefined) {
      const maximize = options.onMaximize;
      listen(bar, "dblclick", /** @type {EventListener} */ ((event) => {
        if (event instanceof MouseEvent && isControl(event.target)) return;
        maximize();
      }));
    }
  }
  if (right !== null) listen(right, "pointerdown", /** @type {EventListener} */ ((event) => resize("r", /** @type {PointerEvent} */ (event))));
  if (bottom !== null) listen(bottom, "pointerdown", /** @type {EventListener} */ ((event) => resize("b", /** @type {PointerEvent} */ (event))));
  if (corner !== null) listen(corner, "pointerdown", /** @type {EventListener} */ ((event) => resize("br", /** @type {PointerEvent} */ (event))));

  return () => {
    active?.();
    for (const remove of attached) remove();
    attached.length = 0;
  };
};
