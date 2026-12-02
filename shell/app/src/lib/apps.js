/**
 * @file The shell's apps, read from the apps slot the extensions fill: the id the windows know
 * them by and the view that draws an app (`carlos-app-<id>`).
 */
import { apps } from "../slots.js";

/** @import { ShellApp } from "../slots.js" */

/**
 * @param {string} id
 * @returns {ShellApp | null}
 */
export const appById = (id) => apps.items.value.find((entry) => entry.id === id) ?? null;

/**
 * The view tag that draws an app.
 * @param {string} id
 * @returns {string}
 */
export const appTag = (id) => "carlos-app-" + id;
