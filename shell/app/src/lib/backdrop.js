/**
 * @file Where a background picture lies for a dark glass tile: the cover placement a tile shows its
 * own slice with. Measuring the tiles and binding the properties is in attach/backdrop.js.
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
