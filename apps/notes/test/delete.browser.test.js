import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import manifest from "../.light/app.js";
import notes from "../src/controllers/notes.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

/**
 * @param {() => boolean} check
 * @param {number} [timeout]
 * @returns {Promise<void>}
 */
const until = async (check, timeout = 4000) => {
  const end = Date.now() + timeout;
  for (;;) {
    if (check()) return;
    if (Date.now() >= end) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

describe("deleting a note", () => {
  before(async () => {
    page = await openPage(manifest, { path: "/" });
  });

  after(async () => {
    await page?.stop();
  });

  it("asks in a sheet first, and Cancel keeps the note", async () => {
    const id = await notes.create();
    await notes.save(id, "Delete me");
    await notes.rows.refresh();
    await opened().navigate(`/note/${id}`);
    await opened().find("note-editor .delete");

    (await opened().find("note-editor .delete")).click();
    const sheet = await opened().find("note-editor carlos-sheet[open]");
    await opened().shows("Delete note?");
    assert.ok(sheet.hasAttribute("open"));

    (await opened().find("note-editor .sheet-actions .cancel")).click();
    await until(() => !sheet.hasAttribute("open"));
    assert.notEqual(notes.find(id), null);

    (await opened().find("note-editor .delete")).click();
    await opened().find("note-editor carlos-sheet[open]");
    (await opened().find("note-editor .sheet-actions .confirm-delete")).click();
    await until(() => notes.find(id) === null);
    await opened().find("notes-list");
    assert.equal(notes.find(id), null);
  });
});
