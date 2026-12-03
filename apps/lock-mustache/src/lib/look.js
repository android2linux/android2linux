/**
 * @file The Mustache lock's pure parts: the date and the clock as the face writes them, where the
 * mustache is along the foot while it slides, and colour contrast for the presets.
 */

const WEEKDAYS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
const MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

/** The last stretch before the lock, in pixels, where the lock pulls the mustache in. */
export const PULL = 24;

/** The mustache's width on the foot, in pixels. */
export const MARK_WIDTH = 76;

/**
 * The eyebrow over the clock: "Wednesday · 2 December".
 * @param {Date} date
 * @returns {string}
 */
export const dateText = (date) => WEEKDAYS[date.getDay()] + " · " + String(date.getDate()) + " " + MONTHS[date.getMonth()];

/**
 * The hours and the minutes, stacked: ["14", "32"].
 * @param {Date} date
 * @returns {[string, string]}
 */
export const clockParts = (date) => [String(date.getHours()).padStart(2, "0"), String(date.getMinutes()).padStart(2, "0")];

/**
 * How far the mustache is along its track, 0 at home and 1 at the lock.
 * @param {number} dx the finger's travel from where it landed, in pixels
 * @param {number} travel the track's length, in pixels
 * @returns {number}
 */
export const progressOf = (dx, travel) => (travel <= 0 ? 0 : Math.min(1, Math.max(0, dx / travel)));

/**
 * Whether the mustache is close enough for the lock to pull it in.
 * @param {number} dx
 * @param {number} travel
 * @returns {boolean}
 */
export const pulled = (dx, travel) => travel > 0 && travel - Math.min(dx, travel) <= PULL;

/**
 * The tilt into the slide, in degrees: none at rest, -7 once it moves.
 * @param {number} dx
 * @returns {number}
 */
export const tiltOf = (dx) => (dx <= 0 ? 0 : -7 * Math.min(1, dx / 40));

/**
 * @param {string} hex "#rrggbb"
 * @returns {[number, number, number]}
 */
const rgbOf = (hex) => {
  const value = /^#([0-9a-f]{6})$/i.exec(hex);
  if (value === null) return [0, 0, 0];
  const n = Number.parseInt(value[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * @param {string} hex
 * @returns {number}
 */
const luminanceOf = (hex) => {
  const [r, g, b] = rgbOf(hex).map((part) => {
    const c = part / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * The WCAG contrast ratio of two colours.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export const contrast = (a, b) => {
  const [hi, lo] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/**
 * The @font-face rule for a theme's font file, or "" when the theme uses the look's own face.
 * The file is on the package's origin (/.carlos/fonts/) on carlOS, and in the page's assets in a tab.
 * @param {string} font a CSS family stack, its first family the face's name
 * @param {string} fontUrl
 * @returns {string}
 */
export const fontFace = (font, fontUrl) => {
  if (fontUrl.length === 0) return "";
  const family = font.split(",")[0].trim().replace(/^["']|["']$/g, "");
  if (family.length === 0) return "";
  const file = fontUrl.slice(fontUrl.lastIndexOf("/") + 1);
  return "@font-face { font-family: \"" + family + "\"; src: url(\"" + fontUrl + "\"), url(\"/assets/fonts/" + file + "\"); font-weight: 100 900; }";
};

/**
 * Selawik, the look's own face, from the shell's files: on the package's origin on carlOS
 * (/.carlos/fonts/) and in the page's assets in a tab (/assets/fonts/).
 */
export const SELAWIK = [
  [300, "selawkl.ttf"],
  [350, "selawksl.ttf"],
  [400, "selawk.ttf"],
  [600, "selawksb.ttf"],
].map(([weight, file]) => "@font-face { font-family: Selawik; font-weight: " + String(weight) + "; src: url(\"/.carlos/fonts/" + String(file) + "\"), url(\"/assets/fonts/" + String(file) + "\"); }").join("\n");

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

/**
 * The lines the face shows beside the music block: while a song is there, its plain line and the
 * weather give way, so the foot stays where it is.
 * @template {{ kind: string }} T
 * @param {T[]} lines
 * @param {boolean} music
 * @returns {T[]}
 */
export const linesBeside = (lines, music) => (music ? lines.filter((line) => line.kind !== "playing" && line.kind !== "weather") : lines);
