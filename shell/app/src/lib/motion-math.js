/**
 * @file The arithmetic of motion.js, with no DOM: a spring's curve, FLIP's transform and a released
 * gesture's decision. The node tests import it.
 */

/** @typedef {{ stiffness: number, damping: number, mass: number }} Spring */
/** @typedef {{ left: number, top: number, width: number, height: number }} Box */

/**
 * A spring from 0 to 1 sampled at 60 Hz until it rests (within 0.001 and nearly still), as a
 * `linear()` easing and its length in ms. `velocity` is the start's speed in distances per second
 * (a finger that would cover the whole distance in a quarter second gives 4).
 * @param {Spring} spring
 * @param {number} [velocity]
 * @returns {{ easing: string, ms: number }}
 */
export const springCurve = ({ stiffness, damping, mass }, velocity = 0) => {
  const dt = 1 / 600;
  let x = 0;
  let v = velocity;
  let t = 0;
  const samples = [0];
  let next = 1 / 60;
  while (t < 3) {
    const a = (stiffness * (1 - x) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    if (t >= next - 1e-9) {
      samples.push(x);
      next += 1 / 60;
      if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
    }
  }
  samples[samples.length - 1] = 1;
  const points = samples.map((value) => String(Math.round(value * 10000) / 10000));
  return { easing: "linear(" + points.join(", ") + ")", ms: Math.round(((samples.length - 1) / 60) * 1000) };
};

/**
 * @param {number} value
 * @param {number} [digits]
 */
const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/**
 * The transform that puts a box drawn at `to` where `from` was: a translate of the top-left
 * corner and a scale of each side (FLIP's "invert"; the origin is the top-left corner).
 * @param {Box} from
 * @param {Box} to
 */
export const flipTransform = (from, to) => {
  const sx = to.width > 0 ? from.width / to.width : 1;
  const sy = to.height > 0 ? from.height / to.height : 1;
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  return "translate(" + round(dx) + "px, " + round(dy) + "px) scale(" + round(sx, 4) + ", " + round(sy, 4) + ")";
};

/**
 * Whether a released gesture completes: past half its distance, or flicked towards the end at more
 * than `flick` distances per second; flicked back the other way, it returns whatever the distance.
 * @param {number} progress 0..1
 * @param {number} velocity distances per second, positive towards the end
 * @param {number} [flick]
 */
export const releaseDecision = (progress, velocity, flick = 1.5) => {
  if (velocity > flick) return true;
  if (velocity < -flick) return false;
  return progress > 0.5;
};
