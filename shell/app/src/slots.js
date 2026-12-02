/**
 * @file The page's open places: the shell's apps, which each app's extension fills, and Settings'
 * pages. The apps controller reads the apps slot; Settings draws the settings-pages slot.
 */
import { defineSlot } from "@lightstart/app";

/** @import { App } from "../../contract.ts" */

/**
 * A shell app's record, with the fields only the page's windows use.
 * @typedef {App & { titleClass?: string, maximized?: boolean, order?: number }} ShellApp
 */

/**
 * One of Settings' pages: what the list shows and the view tag that draws it.
 * @typedef {{ id: string, name: string, icon: string, tint: string, caption: string, view: string, order: number, hidden?: boolean }} SettingsPage
 */

/** @type {import("@lightstart/app").Slot<ShellApp>} */
export const apps = defineSlot("apps");

/** @type {import("@lightstart/app").Slot<SettingsPage>} */
export const settingsPages = defineSlot("settings-pages");
