/**
 * @file The Mustache home's pure parts: the date and the greeting as the face writes them, the apps
 * cut into blocks, where a line leads, the music's position, and colour contrast for the presets.
 */

const WEEKDAYS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
const MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);

/** How many apps a block holds: two columns of five. */
export const BLOCK = 10;

/** How many words a page of the Words layout holds. */
export const WORDS = 8;

/**
 * The eyebrow: "Wednesday · 2 December".
 * @param {Date} date
 * @returns {string}
 */
export const dateText = (date) => WEEKDAYS[date.getDay()] + " · " + String(date.getDate()) + " " + MONTHS[date.getMonth()];

/**
 * The greeting in the clock's place: the hour's, to the person's first name when there is one.
 * @param {Date} date
 * @param {string} name
 * @returns {string}
 */
export const greeting = (date, name) => {
  const hour = date.getHours();
  const words = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first.length > 0 ? words + ", " + first : words;
};

/**
 * Lists cut into blocks: the first list is the first block (the person's own, at most `size`),
 * the rest follow in blocks of `size`.
 * @template T
 * @param {readonly T[]} first
 * @param {readonly T[]} rest
 * @param {number} size
 * @returns {T[][]}
 */
export const blocksOf = (first, rest, size) => {
  /** @type {T[][]} */
  const blocks = [];
  if (first.length > 0) blocks.push(first.slice(0, size));
  const after = [...first.slice(size), ...rest];
  for (let at = 0; at < after.length; at += size) blocks.push(after.slice(at, at + size));
  return blocks;
};

/** @type {Readonly<Record<string, string>>} */
const LINE_APPS = Object.freeze({ messages: "messages", next: "tasks", playing: "music", battery: "settings" });

/**
 * The app a line opens, "" when it opens none (the weather).
 * @param {string} kind
 * @returns {string}
 */
export const lineApp = (kind) => LINE_APPS[kind] ?? "";

/** @type {Readonly<Record<string, string>>} */
const LINE_WORDS = Object.freeze({ messages: "Messages", next: "Today", playing: "Music", weather: "Weather", battery: "Battery" });

/**
 * A line as the Words layout says it: the word, and the line as its caption.
 * @param {{ kind: string, label: string, text: string, detail: string }} line
 * @returns {{ word: string, caption: string, app: string }}
 */
export const lineWord = (line) => ({
  word: LINE_WORDS[line.kind] ?? line.label,
  caption: line.detail.length > 0 ? line.text + " · " + line.detail : line.text,
  app: lineApp(line.kind),
});

/**
 * Where a song is now: carlOS sends its position with the moment it read it, and a playing song goes
 * on by the clock.
 * @param {{ playing: boolean, position: number, duration: number, at: number }} music
 * @param {number} now ms since the epoch
 * @returns {number} seconds
 */
export const songAt = (music, now) => {
  const at = music.playing ? music.position + (now - music.at) / 1000 : music.position;
  return music.duration > 0 ? Math.min(Math.max(0, at), music.duration) : Math.max(0, at);
};

/**
 * The time left, counting down: "-2:41".
 * @param {number} position seconds
 * @param {number} duration seconds
 * @returns {string}
 */
export const timeLeft = (position, duration) => {
  const left = Math.max(0, Math.round(duration - position));
  return "-" + String(Math.floor(left / 60)) + ":" + String(left % 60).padStart(2, "0");
};

/**
 * @param {string} hex
 * @returns {number}
 */
const luminanceOf = (hex) => {
  const value = parseInt(hex.slice(1), 16);
  /** @param {number} channel */
  const linear = (channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear((value >> 16) & 255) + 0.7152 * linear((value >> 8) & 255) + 0.0722 * linear(value & 255);
};

/**
 * WCAG's contrast ratio between two "#rrggbb" colours.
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
