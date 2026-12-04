/**
 * @file What the page itself answers about a web frame: whether it has a controlled frame at all,
 * and the script it gets on a phone so a long press opens no desktop menu. The frame's data, the
 * permission and window requests and the adapter scripts are in lib/frame.js.
 */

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
