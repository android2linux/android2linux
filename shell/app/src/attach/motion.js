/**
 * @file Motion: the shell's one way to move things, on the Web Animations API. Durations, easings and
 * springs are the tokens (styles/tokens.css, from design/system/tokens.mjs); design/GUIDELINES.md
 * §Motion says when each is used. Only transform, opacity and clip-path are animated, so the
 * compositor runs them. `setMotionScale` slows everything down (to look at a transition, or for the
 * capture tools, over `window.__motion`); reduced motion turns movement into a cross-fade at the same
 * timings. The arithmetic (springs, FLIP's transform, a release's decision) is in motion-math.js.
 */
import { flipTransform, releaseDecision, springCurve } from "../lib/motion-math.js";

/** @import { Box, Spring } from "../lib/motion-math.js" */

export { flipTransform, releaseDecision, springCurve };

/**
 * @typedef {Record<string, string | number | null | undefined>} Frame
 * @typedef {{ duration?: string | number, easing?: string, delay?: number, fill?: FillMode, velocity?: number }} MotionOptions
 * @typedef {{ done: Promise<void>, cancel: () => void }} Wait
 */

/** @param {string} name */
const readToken = (name) =>
  typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--motion-" + name).trim();

/**
 * @param {string} text
 * @param {number} fallback
 */
const msOf = (text, fallback) => {
  const match = /^(-?[\d.]+)(ms|s)$/.exec(text);
  if (match === null) return fallback;
  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
};

/** @type {Record<string, number>} */
const FALLBACK_MS = { instant: 100, state: 150, enter: 250, leave: 150, page: 300, move: 350, "tile-turn": 600, stagger: 20 };
/** @type {Record<string, string>} */
const FALLBACK_EASE = {
  ease: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  "ease-in": "cubic-bezier(0.4, 0, 1, 1)",
  "ease-in-out": "cubic-bezier(0.4, 0, 0.2, 1)",
};
/** @type {Record<string, Spring>} */
const SPRINGS = {
  snappy: { stiffness: 420, damping: 38, mass: 1 },
  smooth: { stiffness: 220, damping: 28, mass: 1 },
  bouncy: { stiffness: 300, damping: 18, mass: 1 },
};

let scale = 1;
/** @type {Map<string, number>} */
const durations = new Map();
/** @type {Map<string, string>} */
const easings = new Map();

/** Every duration is multiplied by this; 1 normally. */
export const motionScale = () => scale;

/** @param {number} value */
export const setMotionScale = (value) => {
  scale = Number.isFinite(value) && value > 0 ? value : 1;
};

const reducedQuery = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

/** Whether the person asked for less motion. */
export const reducedMotion = () => reducedQuery !== null && reducedQuery.matches;

/**
 * A duration token in ms, before the motion scale: instant, state, enter, leave, page, move, tile-turn, stagger.
 * @param {string} name
 * @returns {number}
 */
export const durationOf = (name) => {
  const cached = durations.get(name);
  if (cached !== undefined) return cached;
  const value = msOf(readToken(name), FALLBACK_MS[name] ?? 250);
  durations.set(name, value);
  return value;
};

/**
 * An easing token: ease, ease-in, ease-in-out.
 * @param {string} name
 * @returns {string}
 */
export const easingOf = (name) => {
  const cached = easings.get(name);
  if (cached !== undefined) return cached;
  const value = readToken(name) || FALLBACK_EASE[name] || FALLBACK_EASE.ease;
  easings.set(name, value);
  return value;
};

/**
 * A named spring (snappy, smooth, bouncy), starting at `velocity`.
 * @param {string} name
 * @param {number} [velocity]
 * @returns {{ easing: string, ms: number }}
 */
export const spring = (name, velocity = 0) => {
  const params = SPRINGS[name] ?? SPRINGS.smooth;
  if (velocity === 0) {
    const css = readToken("spring-" + name);
    const ms = msOf(readToken("spring-" + name + "-duration"), 0);
    if (css.length > 0 && ms > 0) return { easing: css, ms };
  }
  return springCurve(params, velocity);
};

const MOVING = new Set(["transform", "translate", "scale", "rotate", "clipPath", "clip-path"]);

/**
 * Reduced motion: the same keyframes without movement; with nothing left, null.
 * @param {Frame[]} keyframes
 * @returns {Frame[] | null}
 */
const calmed = (keyframes) => {
  const kept = keyframes.map((frame) => {
    /** @type {Frame} */
    const copy = {};
    for (const [key, value] of Object.entries(frame)) if (!MOVING.has(key)) copy[key] = value;
    return copy;
  });
  return kept.some((frame) => Object.keys(frame).some((key) => key !== "offset" && key !== "easing")) ? kept : null;
};

/**
 * Animate `element` through `keyframes`. `duration` is a token name or ms; `easing` a token name,
 * a spring name ("spring:smooth") or any CSS easing. Answers the Animation (finished at once when
 * there is nothing to play), which a gesture can scrub through its currentTime.
 * @param {Element} element
 * @param {Frame[]} keyframes
 * @param {MotionOptions} [options]
 * @returns {Animation}
 */
export const animate = (element, keyframes, { duration = "enter", easing = "ease", delay = 0, fill = "both", velocity = 0 } = {}) => {
  let ms = typeof duration === "number" ? duration : durationOf(duration);
  let curve = easing;
  if (easing.startsWith("spring:")) {
    const sprung = spring(easing.slice(7), velocity);
    curve = sprung.easing;
    if (typeof duration !== "number") ms = sprung.ms;
  } else if (easing === "ease" || easing.startsWith("ease-"))
    curve = easingOf(easing);

  const frames = reducedMotion() ? calmed(keyframes) : keyframes;
  if (frames === null) return element.animate(/** @type {Keyframe[]} */ ([keyframes[keyframes.length - 1]]), { duration: 0, fill });
  return element.animate(/** @type {Keyframe[]} */ (frames), { duration: ms * scale, delay: delay * scale, easing: curve, fill });
};

/**
 * Move `element` from the box `from` (a rect from before the change) to where it is now. With
 * `radius`, the corners are kept round through the scale by a clip from that radius to none.
 * @param {Element} element
 * @param {Box} from
 * @param {MotionOptions & { radius?: number }} [options]
 */
export const flip = (element, from, options = {}) => {
  const to = element.getBoundingClientRect();
  /** @type {Frame} */
  const first = { transform: flipTransform(from, to), transformOrigin: "0 0" };
  /** @type {Frame} */
  const last = { transform: "none", transformOrigin: "0 0" };
  if (typeof options.radius === "number") {
    first.clipPath = "inset(0 round " + options.radius + "px)";
    last.clipPath = "inset(0 round 0px)";
  }
  return animate(element, [first, last], { duration: "move", easing: "ease-in-out", ...options });
};

/**
 * A wait of `ms` on the animation clock rather than a timer: what paces movement by itself (a live
 * tile's next turn) keeps its pace when the clock is slowed. A cancelled wait never resolves.
 * @param {number} ms
 * @returns {Wait}
 */
export const wait = (ms) => {
  const clock = new Animation(new KeyframeEffect(null, null, { duration: ms * scale }), document.timeline);
  clock.play();
  return {
    done: clock.finished.then(() => undefined, () => new Promise(() => {})),
    cancel: () => clock.cancel(),
  };
};

/**
 * A list or a grid arriving in turn: 20 ms apart, the rest together with the eighth.
 * @param {Iterable<Element>} elements
 * @param {Frame[]} keyframes
 * @param {MotionOptions} [options]
 * @returns {Animation[]}
 */
export const stagger = (elements, keyframes, options = {}) => {
  const step = durationOf("stagger");
  const most = Number(readToken("stagger-max")) || 8;
  return [...elements].map((element, index) =>
    animate(element, keyframes, { ...options, delay: (options.delay ?? 0) + Math.min(index, most - 1) * step }),
  );
};

/** @type {WeakMap<Element, Wait>} */
const cascades = new WeakMap();

/**
 * A page's lists arriving: while `root` carries the class "cascading", the items of its
 * `[data-cascade]` lists rise a little and fade in, in turn (styles/motion.css). A class rather than
 * animations on the items, so a list redrawn a moment later cascades all the same.
 * @param {Element} root
 * @param {{ delay?: number }} [options]
 */
export const cascadeIn = (root, { delay = 60 } = {}) => {
  if (!(root instanceof HTMLElement)) return;
  root.style.setProperty("--carlos-cascade-delay", delay * scale + "ms");
  root.classList.add("cascading");
  const step = durationOf("stagger");
  const most = Number(readToken("stagger-max")) || 8;
  const length = wait(delay + step * most + durationOf("enter"));
  cascades.get(root)?.cancel();
  cascades.set(root, length);
  void length.done.then(() => {
    if (cascades.get(root) !== length) return;
    cascades.delete(root);
    root.classList.remove("cascading");
  });
};

/**
 * Follow a finger along one axis. `distance` is how far a whole gesture goes, in pixels;
 * `direction` 1 for right or down, -1 for left or up. `onStart()` answers whether to begin,
 * `onProgress(p)` gets 0..1 while the finger is down, and `onEnd(complete, velocity)` the decision
 * and the release speed in distances per second. Answers the function that removes the listeners.
 * @param {HTMLElement} element
 * @param {{ axis?: "x" | "y", direction?: 1 | -1, distance: number | (() => number), slop?: number, onStart?: () => boolean | void, onProgress?: (progress: number) => void, onEnd?: (complete: boolean, velocity: number) => void }} options
 * @returns {() => void}
 */
export const gesture = (element, { axis = "y", direction = -1, distance, slop = 8, onStart, onProgress, onEnd }) => {
  /** @type {number | null} */
  let id = null;
  let origin = 0;
  let started = false;
  /** @type {{ t: number, p: number }[]} */
  let samples = [];
  /** @param {PointerEvent} event */
  const position = (event) => (axis === "x" ? event.clientX : event.clientY);
  const total = () => (typeof distance === "function" ? distance() : distance) || 1;

  /** @param {PointerEvent} event */
  const down = (event) => {
    if (id !== null) return;
    id = event.pointerId;
    origin = position(event);
    started = false;
    samples = [{ t: event.timeStamp, p: 0 }];
  };
  /** @param {PointerEvent} event */
  const move = (event) => {
    if (event.pointerId !== id) return;
    const delta = (position(event) - origin) * direction;
    if (!started) {
      if (Math.abs(delta) < slop) return;
      if (delta < 0 || (onStart !== undefined && onStart() === false)) {
        id = null;
        return;
      }
      started = true;
      element.setPointerCapture(event.pointerId);
    }
    const progress = Math.max(0, Math.min(1, delta / total()));
    samples.push({ t: event.timeStamp, p: progress });
    while (samples.length > 2 && event.timeStamp - samples[0].t > 100) samples.shift();
    onProgress?.(progress);
    event.preventDefault();
  };
  /** @param {PointerEvent} event */
  const up = (event) => {
    if (event.pointerId !== id) return;
    id = null;
    if (!started) return;
    started = false;
    const last = samples[samples.length - 1];
    const first = samples[0];
    const seconds = (last.t - first.t) / 1000;
    const velocity = seconds > 0 && event.type === "pointerup" ? (last.p - first.p) / seconds : 0;
    onEnd?.(event.type === "pointerup" && releaseDecision(last.p, velocity), velocity);
  };
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move, { passive: false });
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", up);
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", up);
  };
};

/**
 * Hold an animation at `progress` (0..1) while a finger drives it (build it with easing "linear").
 * @param {Animation} animation
 * @param {number} progress
 */
export const scrub = (animation, progress) => {
  animation.pause();
  const timing = animation.effect?.getComputedTiming();
  animation.currentTime = progress * Number(timing?.duration ?? 0);
};

const TIMING_KEYS = new Set(["offset", "computedOffset", "easing", "composite"]);

/**
 * The finger let go: from wherever `animation` stands, a spring to its last keyframe (`complete`)
 * or back to its first, starting at the release speed. The scrubbed animation is committed and
 * cancelled; answers the spring's Animation, or null when the animation has no target.
 * @param {Animation} animation
 * @param {boolean} complete
 * @param {number} [velocity]
 * @param {string} [springName]
 * @returns {Animation | null}
 */
export const settle = (animation, complete, velocity = 0, springName = "smooth") => {
  const effect = /** @type {KeyframeEffect | null} */ (animation.effect);
  const target = effect?.target;
  if (effect === null || !(target instanceof HTMLElement)) return null;
  const frames = effect.getKeyframes();
  const timing = effect.getComputedTiming();
  const at = Number(animation.currentTime ?? 0) / (Number(timing.duration) || 1);
  const remaining = Math.max(0.01, complete ? 1 - at : at);
  const towards = complete ? velocity : -velocity;
  /** @type {Frame} */
  const end = {};
  for (const [key, value] of Object.entries(frames[complete ? frames.length - 1 : 0])) if (!TIMING_KEYS.has(key)) end[key] = /** @type {string | number | null | undefined} */ (value);
  animation.commitStyles();
  animation.cancel();
  const next = animate(target, [end], { easing: "spring:" + springName, velocity: Math.max(0, towards / remaining) });
  next.finished.then(() => {
    for (const key of Object.keys(end)) target.style.removeProperty(key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()));
  }, () => {});
  return next;
};

if (typeof window !== "undefined") /** @type {{ __motion?: unknown }} */ (window).__motion = { setMotionScale, motionScale };
