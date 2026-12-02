import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defineApp } from "@lightstart/app";
import { openApp } from "@lightstart/app/test";
import note from "../src/models/note.js";
import notes from "../src/controllers/notes.js";

/** @type {import("@lightstart/app/manifest").AppManifest} */
const manifest = {
  app: defineApp({ name: "notes-test", host: "web" }),
  models: [{ name: "note", model: note }],
  controllers: [{ name: "notes", controller: notes }],
  routes: null,
  views: [],
};

/** @param {number} ms @returns {Promise<void>} */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("notes controller", () => {
  it("makes, titles, saves and deletes notes, newest first", async () => {
    const app = await openApp(manifest);
    try {
      const first = await notes.create();
      await notes.save(first, "Shopping\nMilk and eggs");
      await wait(5);
      const second = await notes.create();
      await notes.save(second, "Later idea");
      await notes.rows.refresh();

      assert.equal(notes.rows.value.length, 2);
      assert.equal(notes.rows.value[0]?.id, second);
      const newest = notes.rows.value[0];
      if (newest === undefined) throw new Error("the newest note is missing");
      assert.equal(notes.titleOf(newest), "Later idea");
      assert.equal(notes.find(first)?.text, "Shopping\nMilk and eggs");

      const empty = await notes.create();
      const made = notes.find(empty);
      if (made === null) throw new Error("the new note is missing");
      assert.equal(notes.titleOf(made), "New note");

      await notes.remove(first);
      assert.equal(notes.find(first), null);
      assert.equal(notes.rows.value.length, 2);
    } finally {
      await app.stop();
    }
  });
});
