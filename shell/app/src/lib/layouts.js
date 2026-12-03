/**
 * @file Layouts (design/GUIDELINES.md, "Layouts"): a lock screen and a home that belong together.
 * Mustache is its lock and its home; Metro is Glance and the shell's tiles; Android is to come.
 * The person may pick a lock or a home apart from the layout; "" means the layout's.
 */

/** @typedef {{ id: string, name: string, lock: string, home: string, soon: boolean }} Layout */

/** The shell's own home, the tiles. */
export const TILES = "tiles";

/** @type {ReadonlyArray<Layout>} */
export const LAYOUTS = Object.freeze([
  { id: "mustache", name: "Mustache", lock: "lock-mustache", home: "home-mustache", soon: false },
  { id: "metro", name: "Metro", lock: "lock-glance", home: TILES, soon: false },
  { id: "android", name: "Android", lock: "", home: "", soon: true },
]);

/** The layout a phone starts with. */
export const DEFAULT_LAYOUT = "mustache";

/**
 * The layout by id: a known one that is not still to come, else the default.
 * @param {unknown} id
 * @returns {Layout}
 */
export const layoutOf = (id) =>
  LAYOUTS.find((layout) => layout.id === id && !layout.soon) ?? /** @type {Layout} */ (LAYOUTS.find((layout) => layout.id === DEFAULT_LAYOUT));

/**
 * The lock screen or home to show: the one picked apart from the layout, else the layout's.
 * @param {Layout} layout
 * @param {"lock" | "home"} part
 * @param {unknown} custom
 * @returns {string}
 */
export const partOf = (layout, part, custom) => (typeof custom === "string" && custom.length > 0 ? custom : layout[part]);
