import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appList, appMark, appOfWindow, idOfWindow, installedTiles, textOn, windowEntry, windowId, DEFAULT_HEIGHT, DEFAULT_WIDTH } from "../src/lib/installed.js";

/** @import { Installed } from "../../contract.ts" */

/**
 * @param {string} id
 * @param {string} name
 * @param {Partial<Installed>} [changes]
 * @returns {Installed}
 */
const record = (id, name, changes = {}) => ({
  id,
  kind: "site",
  name,
  description: "",
  icon: { name: "", url: "", file: "", text: "", ink: false },
  color: "#128c4a",
  categories: [],
  layouts: ["phone", "desktop"],
  entry: "https://example.com/",
  window: null,
  adapter: null,
  uses: [],
  version: "",
  source: "catalogue",
  tested: [],
  granted: [],
  start: false,
  notifications: false,
  addedAt: 1,
  updatedAt: 1,
  ...changes,
});

describe("window ids", () => {
  it("names an installed app's window app:<id>", () => {
    assert.equal(windowId("whatsapp"), "app:whatsapp");
    assert.equal(idOfWindow("app:whatsapp"), "whatsapp");
  });

  it("does not read a shell app's id as an installed one", () => {
    assert.equal(idOfWindow("browser"), null);
    assert.equal(appOfWindow("browser", [record("whatsapp", "WhatsApp")]), null);
  });

  it("finds the installed app a window names", () => {
    const whatsapp = record("whatsapp", "WhatsApp");
    assert.equal(appOfWindow("app:whatsapp", [whatsapp]), whatsapp);
    assert.equal(appOfWindow("app:lichess", [whatsapp]), null);
  });
});

describe("the window an installed app opens", () => {
  it("takes the shell's default size when the record has none", () => {
    assert.deepEqual(windowEntry(record("whatsapp", "WhatsApp")), { name: "WhatsApp", width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT });
  });

  it("takes the record's window when it has one", () => {
    const entry = windowEntry(record("whatsapp", "WhatsApp", { window: { width: 900, height: 700, bare: false } }));
    assert.deepEqual(entry, { name: "WhatsApp", width: 900, height: 700 });
  });
});

describe("the list people see", () => {
  it("holds the shell's apps and the installed ones, by name", () => {
    const list = appList([record("whatsapp", "WhatsApp"), record("lichess", "Lichess")]);
    assert.deepEqual(list.slice(0, 3).map((entry) => entry.name), ["Browser", "Camera", "Files"]);
    assert.deepEqual(list.filter((entry) => entry.installed !== undefined).map((entry) => entry.name), ["Lichess", "WhatsApp"]);
    assert.equal(list.find((entry) => entry.name === "Browser")?.app, "browser");
  });
});

describe("installed apps on Start", () => {
  it("makes a door for each start app only, after the home's tiles", () => {
    const tiles = installedTiles([
      record("whatsapp", "WhatsApp", { start: true }),
      record("lichess", "Lichess", { start: false }),
    ]);
    assert.equal(tiles.length, 1);
    assert.equal(tiles[0]?.kind, "door");
    assert.equal(tiles[0]?.door?.name, "WhatsApp");
    assert.equal(tiles[0]?.door?.installed, "whatsapp");
    assert.equal(tiles[0]?.door?.color, "#128c4a");
  });

  it("gives a door its picture, its letters, or its first letter", () => {
    const pictured = installedTiles([record("whatsapp", "WhatsApp", { start: true, icon: { name: "", url: "https://example.com/icon.png", file: "", text: "", ink: false } })]);
    assert.equal(pictured[0]?.door?.image, "https://example.com/icon.png");
    assert.equal(pictured[0]?.door?.text, undefined);
    const letter = installedTiles([record("whatsapp", "WhatsApp", { start: true })]);
    assert.equal(letter[0]?.door?.text, "W");
  });
});

describe("marks and text", () => {
  it("reads a record's mark as its picture, its letters, or its first letter", () => {
    assert.deepEqual(appMark(record("whatsapp", "WhatsApp", { icon: { name: "", url: "https://example.com/i.png", file: "", text: "", ink: false } })), {
      url: "https://example.com/i.png",
      text: "",
      colour: "#128c4a",
      ink: false,
    });
    assert.equal(appMark(record("whatsapp", "WhatsApp")).text, "W");
  });

  it("turns white text dark and dark text light", () => {
    assert.equal(textOn("#ffffff"), "#14161c");
    assert.equal(textOn("#000000"), "#ffffff");
    assert.equal(textOn(""), "#ffffff");
  });
});
