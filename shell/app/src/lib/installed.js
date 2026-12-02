/**
 * @file The installed apps' place in the shell: the id a window knows them by (`app:<id>`, which a
 * shell app's id can never be), the entry a window opens with, the list All apps and Start read,
 * the door tiles a start app adds, and the text colour for an app's colour.
 */
import { textFor } from "./blend.js";
import { APPS } from "./apps.js";

/** @import { Installed } from "../../../contract.ts" */
/** @import { HomeTile } from "./home.js" */

export const DEFAULT_WIDTH = 1200;
export const DEFAULT_HEIGHT = 860;

/**
 * @typedef {{
 *   name: string,
 *   width: number,
 *   height: number,
 *   maximized?: boolean,
 * }} WindowEntry
 */

/**
 * @typedef {{ name: string, app?: string, installed?: Installed }} AppListEntry
 */

/**
 * @param {string} id
 * @returns {string}
 */
export const windowId = (id) => "app:" + id;

/**
 * The installed app's id a window id names, else null.
 * @param {string} id
 * @returns {string | null}
 */
export const idOfWindow = (id) => (id.startsWith("app:") ? id.slice(4) : null);

/**
 * @param {string} id
 * @param {readonly Installed[]} installed
 * @returns {Installed | null}
 */
export const appOfWindow = (id, installed) => {
  const appId = idOfWindow(id);
  return appId === null ? null : installed.find((entry) => entry.id === appId) ?? null;
};

/**
 * The window an installed app opens: its record's size, else the shell's default.
 * @param {Installed} record
 * @returns {WindowEntry}
 */
export const windowEntry = (record) => ({
  name: record.name,
  width: record.window?.width ?? DEFAULT_WIDTH,
  height: record.window?.height ?? DEFAULT_HEIGHT,
});

/**
 * Every app people see in a list: the shell's own, then the installed ones, by name.
 * @param {readonly Installed[]} installed
 * @returns {AppListEntry[]}
 */
export const appList = (installed) =>
  [
    ...APPS.map((app) => ({ name: app.name, app: app.id })),
    ...installed.map((record) => ({ name: record.name, installed: record })),
  ].sort((a, b) => a.name.localeCompare(b.name));

/**
 * A door for every installed app that asked for a tile on Start, in the order they were installed.
 * @param {readonly Installed[]} installed
 * @returns {HomeTile[]}
 */
export const installedTiles = (installed) =>
  installed
    .filter((record) => record.start === true)
    .map((record) => ({
      kind: "door",
      cols: 1,
      steps: 2,
      priority: 6,
      door: {
        name: record.name,
        color: record.color.length > 0 ? record.color : "#4b5563",
        mark: record.icon.ink === true ? "#15171c" : "#ffffff",
        image: record.icon.url.length > 0 ? record.icon.url : undefined,
        text: record.icon.text.length > 0 ? record.icon.text : record.icon.url.length === 0 ? record.name.charAt(0).toUpperCase() : undefined,
        ink: record.icon.ink,
        installed: record.id,
      },
    }));

/**
 * The mark for a row or a title bar: the record's picture, its letters, else its first letter.
 * @typedef {{ url: string, text: string, colour: string, ink: boolean }} AppMark
 * @param {Installed} record
 * @returns {AppMark}
 */
export const appMark = (record) => ({
  url: record.icon.url,
  text: record.icon.text.length > 0 ? record.icon.text : record.icon.url.length === 0 ? record.name.charAt(0).toUpperCase() : "",
  colour: record.color,
  ink: record.icon.ink,
});

/**
 * Dark or light text that reads on an app's colour.
 * @param {string} colour
 * @returns {string}
 */
export const textOn = (colour) => {
  const match = /^#([0-9a-f]{6})$/i.exec(colour.trim());
  if (match === null) return "#ffffff";
  const value = match[1];
  const rgb = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16));
  return textFor("rgb(" + rgb.join(", ") + ")");
};
