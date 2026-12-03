/**
 * @file What the Browser and an installed app do with a web frame: whether the page has a
 * controlled frame at all, a permission request answered (a download allowed, the rest denied), a
 * new-window request read, and an installed app's adapter written as content scripts.
 */
/** @import { AdapterCode } from "../../../contract.ts" */

/**
 * A frame element as the controlled-frame APIs see it.
 * @typedef {Element & {
 *   setZoom?: (zoom: number) => unknown,
 *   reload?: () => void,
 *   addContentScripts?: (scripts: unknown[]) => unknown,
 *   executeScript?: (details: { code: string }) => unknown,
 *   canGoBack?: () => boolean,
 *   back?: () => unknown,
 *   goBack?: () => unknown,
 *   request?: { createWebRequestInterceptor?: (options: unknown) => { addEventListener: (name: string, fn: (event: unknown) => void) => void } },
 * }} FrameElement
 */

export const FRAME_READY = "__carlos_frame_ready__";

/** @returns {boolean} */
export const hasControlledFrame = () => {
  const globals = /** @type {{ HTMLControlledFrameElement?: unknown }} */ (globalThis);
  if (typeof globals.HTMLControlledFrameElement === "function") return true;
  try {
    return "src" in document.createElement("controlledframe");
  } catch {
    return false;
  }
};

/**
 * A frame's permission request: a download is allowed, everything else denied, and it is logged.
 * @param {Event} event
 * @param {(level: string, text: string) => void} log
 */
export const handlePermission = (event, log) => {
  const ev = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (event));
  const nested = typeof ev.permissionRequest === "object" && ev.permissionRequest !== null ? /** @type {Record<string, unknown>} */ (ev.permissionRequest) : {};
  const permission = typeof ev.permission === "string" ? ev.permission : typeof nested.permission === "string" ? nested.permission : "";
  const raw = ev.request ?? nested.request;
  const request = typeof raw === "object" && raw !== null ? /** @type {Record<string, unknown>} */ (raw) : null;
  const url = request !== null && typeof request.url === "string" ? request.url : typeof ev.url === "string" ? ev.url : "";
  if (permission === "download" && request !== null && typeof request.allow === "function")
    try {
      /** @type {() => void} */ (request.allow)();
      log("info", "permission allowed download " + url);
      return;
    } catch (error) {
      log("warn", "could not allow download: " + String(error));
    }
  try {
    if (request !== null && typeof request.deny === "function") /** @type {() => void} */ (request.deny)();
    else if (request !== null && typeof request.cancel === "function") /** @type {() => void} */ (request.cancel)();
    else if (typeof ev.preventDefault === "function") /** @type {() => void} */ (ev.preventDefault)();
  } catch (error) {
    log("warn", "could not deny " + permission + ": " + String(error));
  }
  log("info", "permission denied " + permission + " " + url);
};

/**
 * A frame's new-window request: where it wants to go and, when the frame can take it, its attach.
 * @param {Event} event
 * @returns {{ url: string, attach: ((frame: Element) => unknown) | null }}
 */
export const newWindowRequest = (event) => {
  const ev = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (event));
  const popup = typeof ev.window === "object" && ev.window !== null ? /** @type {Record<string, unknown>} */ (ev.window) : null;
  const url = popup !== null && typeof popup.targetUrl === "string" ? popup.targetUrl : typeof ev.targetUrl === "string" ? ev.targetUrl : "";
  const attach = popup !== null && typeof popup.attach === "function" ? /** @type {(frame: Element) => unknown} */ (popup.attach) : null;
  return { url, attach };
};

/**
 * An installed app's adapter as the scripts `addContentScripts` takes, matching its entry's origin.
 * @param {string} entry
 * @param {AdapterCode | null} adapter
 * @returns {unknown[]}
 */
export const adapterScripts = (entry, adapter) => {
  if (adapter === null) return [];
  let origin = "";
  try {
    origin = new URL(entry).origin;
  } catch {
    return [];
  }
  const urlPatterns = [origin + "/*"];
  const runAt = adapter.runAt === "document-start" ? "document-start" : "document-idle";
  /** @type {unknown[]} */
  const scripts = [];
  if (adapter.css.length > 0) scripts.push({ name: "carlos-app-adapter-css", css: { code: adapter.css }, urlPatterns, runAt });
  if (adapter.js.length > 0) scripts.push({ name: "carlos-app-adapter-js", js: { code: adapter.js }, urlPatterns, runAt });
  return scripts;
};

/** Holds back Chromium's desktop menu, which a long press opens on a touch screen, except in text fields (copy and paste). @type {string} */
const NO_MENU_CODE = "document.addEventListener('contextmenu',function(e){var t=e.target;if(t&&t.closest&&t.closest('input,textarea,[contenteditable]:not([contenteditable=\"false\"])'))return;e.preventDefault();},true);";

/**
 * On a phone, the script every controlled frame gets so a long press opens no desktop menu (the
 * shell's own page does the same, controllers/system.js); none on a larger screen, where the
 * menu is the right click's, nor while Settings › About's developer switch keeps the menu (and
 * its Inspect) on. A frame takes the switch when it next opens.
 * @returns {unknown[]}
 */
export const noMenuScripts = () =>
  typeof document !== "undefined" && document.documentElement.dataset.size === "compact" && document.documentElement.dataset.devmenu !== "on"
    ? [{ name: "carlos-no-menu", js: { code: NO_MENU_CODE }, urlPatterns: ["http://*/*", "https://*/*"], runAt: "document-start", allFrames: true, matchAboutBlank: true }]
    : [];

/**
 * Keeps a frame at its own size (zoom 1) inside the shell's zoomed page: Chromium remembers a zoom
 * per site, so a frame once given another keeps it across restarts unless told otherwise.
 * @param {FrameElement} frame
 */
export const resetZoom = (frame) => {
  if (typeof frame.setZoom !== "function") return;
  try {
    Promise.resolve(frame.setZoom(1)).catch(() => undefined);
  } catch {}
};
