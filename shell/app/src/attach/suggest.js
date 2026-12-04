/**
 * @file The keyboard's word suggestions with the person's own store, read from the page: lib/suggest.js
 * holds the lists and the matching, and this hands it the browser's localStorage. A caller may pass
 * another store instead.
 */
import { createSuggest as createSuggestIn } from "../lib/suggest.js";

/** @typedef {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} Store */

/**
 * @param {{ storage?: Store | null, fetchText?: (url: string) => Promise<string> }} [options]
 */
export const createSuggest = (options = {}) =>
  createSuggestIn({ ...options, storage: options.storage ?? (typeof localStorage === "undefined" ? null : localStorage) });
