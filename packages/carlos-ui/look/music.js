/**
 * @file The look's music: where a song is, the time left, and the controls' glyphs.
 */
import { html, svg } from "@lightstart/light/html";

/**
 * Where a song is now: carlOS sends its position with the moment it read it, and a playing song goes
 * on by the clock.
 * @param {{ playing: boolean, position: number, duration: number, at: number }} music
 * @param {number} now ms since the epoch
 * @returns {number} seconds
 */
export const songAt = (music, now) => {
  const at = music.playing ? music.position + (now - music.at) / 1000 : music.position;
  return music.duration > 0 ? Math.min(music.duration, Math.max(0, at)) : Math.max(0, at);
};

/**
 * The time left, as the face writes it: "-2:41".
 * @param {number} position seconds
 * @param {number} duration seconds
 * @returns {string}
 */
export const timeLeft = (position, duration) => {
  const left = Math.max(0, Math.round(duration - position));
  return "-" + String(Math.floor(left / 60)) + ":" + String(left % 60).padStart(2, "0");
};

/** The previous-track glyph. */
export const PREVIOUS = html`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg`<path d="M18 6L9 12l9 6z" fill="currentColor"></path><path d="M6 6v12"></path>`}</svg>`;

/** The next-track glyph. */
export const NEXT = html`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg`<path d="M6 6l9 6-9 6z" fill="currentColor"></path><path d="M18 6v12"></path>`}</svg>`;

/** The pause glyph. */
export const PAUSE = html`<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${svg`<rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect>`}</svg>`;

/** The play glyph. */
export const PLAY = html`<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${svg`<path d="M7 5l12 7-12 7z"></path>`}</svg>`;
