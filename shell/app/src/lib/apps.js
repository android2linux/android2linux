/**
 * @file The shell's apps: the id the windows know them by, the name and icon Start and the switcher
 * show, the view that draws the app (`carlos-app-<id>`), and the window a desktop opens for it. On a
 * phone every window is the whole screen and the sizes are ignored.
 */

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   icon: string,
 *   width: number,
 *   height: number,
 *   bare?: boolean,
 *   titleClass?: string,
 *   maximized?: boolean,
 * }} AppEntry
 */

/** @type {ReadonlyArray<AppEntry>} */
export const APPS = Object.freeze([
  { id: "browser", name: "Browser", icon: "browser", width: 1440, height: 900, bare: true, titleClass: "tabbar", maximized: true },
  { id: "files", name: "Files", icon: "files", width: 1500, height: 900 },
  { id: "settings", name: "Settings", icon: "settings", width: 1200, height: 860 },
  { id: "terminal", name: "Terminal", icon: "terminal", width: 1000, height: 640 },
  { id: "messages", name: "Messages", icon: "messages", width: 1080, height: 760 },
  { id: "phone", name: "Phone", icon: "phone", width: 460, height: 820 },
  { id: "tasks", name: "Tasks", icon: "tasks", width: 1400, height: 940 },
  { id: "camera", name: "Camera", icon: "camera", width: 520, height: 820 },
  { id: "photos", name: "Photos", icon: "photos", width: 520, height: 820 },
  { id: "music", name: "Music", icon: "music", width: 1060, height: 760 },
  { id: "store", name: "Store", icon: "store", width: 1200, height: 860 },
]);

/**
 * @param {string} id
 * @returns {AppEntry | null}
 */
export const appById = (id) => APPS.find((entry) => entry.id === id) ?? null;

/**
 * The view tag that draws an app.
 * @param {string} id
 * @returns {string}
 */
export const appTag = (id) => "carlos-app-" + id;
