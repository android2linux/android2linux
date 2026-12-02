/**
 * @file Start's home on the phone as data: each tile's kind, its size in columns and steps of the
 * grid (design/grid/GRID.md), its priority (a short screen drops the lowest first; the dock always
 * keeps the last step) and, for a door, what it opens.
 */
import { TILES } from "./catalog.js";

/**
 * @typedef {{ name: string, color: string, mark: string, glyph?: string, text?: string, image?: string, ink?: boolean, app?: string, url?: string, installed?: string }} Door
 * @typedef {{ kind: string, cols: number, steps: number, priority: number, door?: Door }} HomeTile
 */

/** @type {ReadonlyArray<HomeTile>} */
export const HOME = Object.freeze([
  { kind: "person", cols: 2, steps: 4, priority: 9 },
  { kind: "hub", cols: 2, steps: 4, priority: 9 },
  { kind: "today", cols: 4, steps: 4, priority: 9 },
  { kind: "player", cols: 4, steps: 1, priority: 7 },
  { kind: "door", cols: 1, steps: 2, priority: 6, door: { name: "Browser", color: TILES.cobalt, mark: "#7aa7ff", glyph: "globe", app: "browser" } },
  { kind: "runs", cols: 1, steps: 2, priority: 6 },
  { kind: "door", cols: 1, steps: 2, priority: 5, door: { name: "Hacker News", color: "#ff6600", mark: "#ff8a3d", text: "Y", ink: true, url: "https://news.ycombinator.com" } },
  { kind: "door", cols: 1, steps: 2, priority: 5, door: { name: "GitHub", color: "#24292f", mark: "#fff", glyph: "github", url: "https://github.com" } },
  { kind: "suggested", cols: 2, steps: 2, priority: 6 },
  { kind: "door", cols: 1, steps: 2, priority: 4, door: { name: "Files", color: TILES.files, mark: "#f6c454", glyph: "folder", app: "files" } },
  { kind: "workshop", cols: 1, steps: 2, priority: 4, door: { name: "Workshop", color: "#4b5563", mark: "#d7dde8", glyph: "wrench" } },
]);
