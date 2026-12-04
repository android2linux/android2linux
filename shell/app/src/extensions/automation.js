/**
 * @file The automation hooks (attach/automation.js: `window.__shell`, `__browser`, `__settings`),
 * published as soon as the controllers run and before the first view draws, so a program that
 * drives carlOS over the DevTools protocol finds them once the page is up; taken down when the app
 * stops.
 */
import { defineExtension } from "@lightstart/app";
import { attachAutomation } from "../attach/automation.js";

/** @type {(() => void) | null} */
let stop = null;

export default defineExtension({
  name: "automation",
  connected() {
    stop = attachAutomation();
  },
  disconnected() {
    stop?.();
    stop = null;
  },
});
