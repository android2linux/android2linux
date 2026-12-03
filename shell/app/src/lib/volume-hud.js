/**
 * @file What the volume keys' level shows: the backend's Volume read into a level from 0 to 100
 * and whether it is silent (muted, or at 0).
 */

/**
 * @param {unknown} value
 * @returns {{ level: number, muted: boolean } | null}
 */
export const hudOf = (value) => {
  if (typeof value !== "object" || value === null) return null;
  const volume = /** @type {Record<string, unknown>} */ (value);
  if (volume.present === false || typeof volume.level !== "number" || !Number.isFinite(volume.level)) return null;
  const level = Math.max(0, Math.min(100, Math.round(volume.level)));
  return { level, muted: volume.muted === true || level === 0 };
};
