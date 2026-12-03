/**
 * @file The choices the old shell kept in localStorage (`carlos.theme`, `carlos.background`,
 * `carlos.font`, `carlos.onboarded`, `carlos.booted`, `carlos.dnd`), read once so a phone updated to this shell
 * keeps its look and does not run the first-use steps again. A page without localStorage answers
 * nothing.
 */
import { backgroundOf, fontOf, tileStyleOf } from "./appearance.js";

/**
 * @param {{ getItem: (key: string) => string | null } | null} storage
 * @returns {{ tiles: string, background: string, font: string, onboarded: boolean, booted: boolean, quiet: boolean }}
 */
export const legacySettings = (storage) => {
  /** @param {string} key */
  const read = (key) => {
    try {
      return storage === null ? null : storage.getItem("carlos." + key);
    } catch {
      return null;
    }
  };
  return {
    tiles: tileStyleOf(read("theme")),
    background: backgroundOf(read("background")),
    font: fontOf(read("font")),
    onboarded: read("onboarded") === "1",
    booted: read("booted") === "1",
    quiet: read("dnd") === "on",
  };
};
