/**
 * @file What the phone can look like, as data: Metro's tile styles, the backgrounds with their credits and the
 * typefaces, in the order Settings and the first-use steps offer them, and how a choice becomes the
 * page's custom properties. A value this version does not know falls back to the default, so a
 * saved choice from an older or newer shell never leaves the page unstyled.
 */

/** Metro's tile styles: solid colours, glass over the background, or the theme's ink on its ground. */
export const TILE_STYLES = Object.freeze([
  { id: "solid", name: "Solid" },
  { id: "glass", name: "Glass" },
  { id: "tinted", name: "Tinted" },
  { id: "dark", name: "Dark glass" },
  { id: "themed", name: "Themed" },
]);

export const DEFAULT_TILES = "solid";
export const DEFAULT_BACKGROUND = "dunes-mist";
export const DEFAULT_FONT = "selawik";

export const BACKGROUNDS = Object.freeze([
  { id: "aurora", name: "Aurora", file: "aurora.jpg", credit: "carlOS" },
  { id: "aurora-peak", name: "Aurora over Grøtfjorden", file: "aurora-peak.jpg", credit: "Alexandros Kournoutis, Pexels" },
  { id: "aurora-hills", name: "Aurora over mountains", file: "aurora-hills.jpg", credit: "Monica Oprea, Pexels" },
  { id: "aurora-pillar", name: "Aurora pillar", file: "aurora-pillar.jpg", credit: "Stijn Dijkstra, Pexels" },
  { id: "veil-nebula", name: "Veil Nebula", file: "veil-nebula.jpg", credit: "NASA/JPL-Caltech" },
  { id: "cosmic-cliffs", name: "Cosmic Cliffs", file: "cosmic-cliffs.jpg", credit: "NASA, ESA, CSA, STScI" },
  { id: "earth-limb", name: "Earth's limb", file: "earth-limb.jpg", credit: "NASA/JSC" },
  { id: "earth-horizon", name: "Earth's horizon", file: "earth-horizon.jpg", credit: "NASA/JSC" },
  { id: "mountains-dawn", name: "Mountains at dawn", file: "mountains-dawn.jpg", credit: "Radomir Moysia, Unsplash" },
  { id: "dunes-mist", name: "Dunes in mist", file: "dunes-mist.jpg", credit: "Junel Mujar, Unsplash" },
  { id: "red-dune-fog", name: "Red dune in fog", file: "red-dune-fog.jpg", credit: "alex, Unsplash" },
  { id: "fluted-glass", name: "Fluted glass", file: "fluted-glass.jpg", credit: "Rick Barrett, Unsplash" },
  { id: "golden-waves", name: "Golden waves", file: "golden-waves.jpg", credit: "Daniel Olah, Unsplash" },
  { id: "ice-drop", name: "Ice drop", file: "ice-drop.jpg", credit: "Maxence Pira, Unsplash" },
]);

export const FONTS = Object.freeze([
  { id: "selawik", name: "Selawik", family: "Selawik" },
  { id: "geist", name: "Geist", family: "Geist" },
  { id: "sora", name: "Sora", family: "Sora" },
  { id: "bricolage", name: "Bricolage Grotesque", family: "Bricolage Grotesque" },
  { id: "outfit", name: "Outfit", family: "Outfit" },
]);

const FALLBACK_FONT = '"Segoe UI", "Noto Sans", "DejaVu Sans", sans-serif';

/**
 * @param {ReadonlyArray<{ id: string }>} list
 * @param {unknown} id
 * @param {string} fallback
 * @returns {string}
 */
const known = (list, id, fallback) => (typeof id === "string" && list.some((entry) => entry.id === id) ? id : fallback);

/** @param {unknown} id */
export const tileStyleOf = (id) => known(TILE_STYLES, id, DEFAULT_TILES);
/** @param {unknown} id */
export const backgroundOf = (id) => known(BACKGROUNDS, id, DEFAULT_BACKGROUND);
/** @param {unknown} id */
export const fontOf = (id) => known(FONTS, id, DEFAULT_FONT);

/**
 * The background's file under `/assets/wallpapers/`.
 * @param {string} id
 * @returns {string}
 */
export const backgroundFile = (id) => (BACKGROUNDS.find((entry) => entry.id === backgroundOf(id)) ?? BACKGROUNDS[0]).file;

/**
 * The `--font-family-base` stack for a typeface: the chosen family first, then the system's.
 * @param {string} id
 * @returns {string}
 */
export const fontStack = (id) => '"' + (FONTS.find((entry) => entry.id === fontOf(id)) ?? FONTS[0]).family + '", ' + FALLBACK_FONT;

/**
 * An accent given as six hex digits (with or without the #), or null.
 * @param {unknown} value
 * @returns {string | null}
 */
export const accentOf = (value) => {
  if (typeof value !== "string") return null;
  const hex = value.replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(hex) ? "#" + hex.toLowerCase() : null;
};
