import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clockParts, dateParts, dragPlace, filterEntries, groupByLetter, resizeSize, tabLabel } from "../src/lib/desktop.js";

describe("desktop", () => {
  it("writes the taskbar's clock", () => {
    const parts = clockParts(new Date(2026, 11, 1, 9, 5));
    assert.deepEqual(parts, { time: "09:05", date: "01/12/2026" });
  });

  it("writes the date tile", () => {
    const parts = dateParts(new Date(2026, 11, 1, 9, 5));
    assert.deepEqual(parts, { day: "1", weekday: "Tuesday", month: "December" });
  });

  it("keeps a dragged window inside the area", () => {
    const area = { width: 1000, height: 800 };
    assert.deepEqual(dragPlace({ x: 100, y: 100 }, 50, -20, area), { x: 150, y: 80 });
    assert.deepEqual(dragPlace({ x: 100, y: 100 }, -300, -300, area), { x: 0, y: 0 });
    assert.deepEqual(dragPlace({ x: 900, y: 700 }, 500, 500, area), { x: 910, y: 760 });
  });

  it("resizes from an edge or the corner, never past its minimum or the area", () => {
    const area = { width: 1000, height: 800 };
    const origin = { x: 100, y: 100 };
    const start = { width: 800, height: 600 };
    assert.deepEqual(resizeSize(start, -500, 0, "r", area, origin), { width: 420, height: 600 });
    assert.deepEqual(resizeSize(start, 500, 0, "r", area, origin), { width: 900, height: 600 });
    assert.deepEqual(resizeSize(start, 0, -500, "b", area, origin), { width: 800, height: 260 });
    assert.deepEqual(resizeSize(start, 0, 500, "b", area, origin), { width: 800, height: 700 });
    assert.deepEqual(resizeSize(start, -500, -500, "br", area, origin), { width: 420, height: 260 });
  });

  it("filters All apps by name, ignoring case and whitespace", () => {
    const entries = [{ name: "Files" }, { name: "Settings" }, { name: "Browser" }];
    assert.deepEqual(filterEntries(entries, " fi ").map((entry) => entry.name), ["Files"]);
    assert.deepEqual(filterEntries(entries, "BROW").map((entry) => entry.name), ["Browser"]);
    assert.equal(filterEntries(entries, ""), entries);
  });

  it("groups All apps under their initial", () => {
    const entries = [{ name: "Files" }, { name: "Firefox" }, { name: "Settings" }];
    assert.deepEqual(groupByLetter(entries).map((group) => [group.letter, group.entries.map((entry) => entry.name)]), [
      ["F", ["Files", "Firefox"]],
      ["S", ["Settings"]],
    ]);
  });

  it("says the browser's tab count", () => {
    assert.equal(tabLabel(0), "0 tabs");
    assert.equal(tabLabel(1), "1 tab");
    assert.equal(tabLabel(3), "3 tabs");
  });
});
