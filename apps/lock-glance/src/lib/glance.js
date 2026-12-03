/**
 * @file Glance's pure parts: the clock and the date as the tiles write them, how far Today is
 * done, when a released swipe opens the lock, and where a file of the shell's is (on the package's
 * origin on carlOS, in the page's own folders in a tab).
 */

const WEEKDAYS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
const MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

/** The swipe: how far up a finger lifts the face before it lets go (a share of the height), the peek a touch gives, and how far a finger moves before it is a drag. */
export const SWIPE = 0.4;
export const PEEK = 24;
export const TAP = 10;

/**
 * "20:22".
 * @param {Date} date
 * @returns {string}
 */
export const clockText = (date) => String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");

/**
 * "Wednesday, 2 December".
 * @param {Date} date
 * @returns {string}
 */
export const dateText = (date) => WEEKDAYS[date.getDay()] + ", " + String(date.getDate()) + " " + MONTHS[date.getMonth()];

/**
 * Today's bar, 0 to 100.
 * @param {number} done
 * @param {number} total
 * @returns {number}
 */
export const donePercent = (done, total) => (total > 0 ? Math.round((Math.min(done, total) / total) * 100) : 0);

/**
 * Whether a released swipe opens the lock: past half its distance, or flicked up faster than
 * `flick` distances a second; flicked back down, it stays whatever the distance.
 * @param {number} progress 0..1
 * @param {number} velocity distances per second, positive upwards
 * @param {number} [flick]
 * @returns {boolean}
 */
export const releaseDecision = (progress, velocity, flick = 1.5) => {
  if (velocity > flick) return true;
  if (velocity < -flick) return false;
  return progress > 0.5;
};

/**
 * A CSS image list for one of the shell's files: carlOS's path first (on this package's origin),
 * then where a tab finds it in the page's own build, so whichever exists shows.
 * @param {string} url a "/.carlos/..." path, or any other URL used as it is
 * @returns {string}
 */
export const shellImage = (url) => {
  if (url.length === 0) return "none";
  if (!url.startsWith("/.carlos/")) return "url(\"" + url + "\")";
  const tab = url.startsWith("/.carlos/wallpapers/") ? "/assets/wallpapers/" + url.slice("/.carlos/wallpapers/".length) : "/" + url.slice("/.carlos/".length);
  return "url(\"" + url + "\"), url(\"" + tab + "\")";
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
