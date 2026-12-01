import assert from "node:assert/strict";
import test from "node:test";
import { dateText, formatBytes, gigabytes, joinPath, kindOf, parentOf, visibleEntries } from "../src/lib/files.js";

/** @typedef {{ name: string, kind: "file" | "folder", size: number, modified: number, type: string }} Entry */
/**
 * @param {Partial<Entry>} patch
 * @returns {Entry}
 */
const entry = (patch) => ({ name: "file.txt", kind: "file", size: 0, modified: 0, type: "File", ...patch });

test("formatBytes keeps the old units", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(1023), "1023 B");
  assert.equal(formatBytes(1024), "1.0 KiB");
  assert.equal(formatBytes(1024 * 1024), "1.0 MiB");
  assert.equal(formatBytes(1024 * 1024 * 1024), "1.00 GiB");
  assert.equal(formatBytes(-4), "0 B");
});

test("gigabytes shows a whole number without a decimal", () => {
  assert.equal(gigabytes(2 * 1024 * 1024 * 1024), "2 GB");
  assert.equal(gigabytes(1.5 * 1024 * 1024 * 1024), "1.5 GB");
});

test("joinPath adds a trimmed name to a base", () => {
  assert.equal(joinPath("", "Photos"), "Photos");
  assert.equal(joinPath("Downloads", "  x  "), "Downloads/x");
  assert.equal(joinPath("Downloads", "   "), "Downloads");
});

test("parentOf walks up one folder", () => {
  assert.equal(parentOf(""), "");
  assert.equal(parentOf("Downloads"), "");
  assert.equal(parentOf("Downloads/a/b"), "Downloads/a");
});

test("dateText names today and yesterday", () => {
  const now = new Date(2026, 4, 12, 15, 30);
  assert.equal(dateText(new Date(2026, 4, 12, 9, 5).getTime(), now), "Today, 09:05");
  assert.equal(dateText(new Date(2026, 4, 11, 23, 59).getTime(), now), "Yesterday, 23:59");
  assert.equal(dateText(new Date(2026, 3, 1, 8, 7).getTime(), now), "01/04/2026 08:07");
});

test("kindOf gives each kind its icon and colour", () => {
  assert.deepEqual(kindOf(entry({ kind: "folder" })), ["folder", "#f0a30a"]);
  assert.deepEqual(kindOf(entry({ name: "a.zip" })), ["archive", "#6a00ff"]);
  assert.deepEqual(kindOf(entry({ name: "a.iso" })), ["disk", "#00aba9"]);
  assert.deepEqual(kindOf(entry({ name: "a.png" })), ["image", "#008a00"]);
  assert.deepEqual(kindOf(entry({ name: "a.mp3" })), ["music", "#d80073"]);
  assert.deepEqual(kindOf(entry({ name: "a.pdf" })), ["doc", "#a20025"]);
  assert.deepEqual(kindOf(entry({ name: "a.md" })), ["notes", "#4d5b70"]);
  assert.deepEqual(kindOf(entry({ name: "a.sh" })), ["terminal", "#4d5b70"]);
});

test("visibleEntries filters and puts folders first", () => {
  const entries = [entry({ name: "b.txt" }), entry({ name: "A", kind: "folder" }), entry({ name: "a.txt" })];
  const shown = visibleEntries(entries, "", "name", true);
  assert.deepEqual(shown.map((item) => item.name), ["A", "a.txt", "b.txt"]);
  assert.deepEqual(visibleEntries(entries, "a.t", "name", true).map((item) => item.name), ["a.txt"]);
});

test("visibleEntries sorts by size in both directions", () => {
  const entries = [entry({ name: "a", size: 3 }), entry({ name: "b", size: 1 }), entry({ name: "c", size: 2 })];
  assert.deepEqual(visibleEntries(entries, "", "size", true).map((item) => item.name), ["b", "c", "a"]);
  assert.deepEqual(visibleEntries(entries, "", "size", false).map((item) => item.name), ["a", "c", "b"]);
});
