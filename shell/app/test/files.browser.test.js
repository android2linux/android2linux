import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import files from "../src/controllers/files.js";
import windows from "../src/controllers/windows.js";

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

/**
 * @param {string} name
 * @returns {Element}
 */
const row = (name) => {
  const found = [...document.querySelectorAll("carlos-app-files .row")].find((element) => element.querySelector(".row-name")?.textContent === name);
  if (found === undefined) throw new Error("no row " + name);
  return found;
};

describe("Files, on the demo backend", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("opens a folder, selects and renames an entry, then searches it", async () => {
    windows.open("files");
    await opened().find("carlos-app-files");
    await until(() => files.places.value.length > 0 && files.path.value === "Downloads");
    await opened().settle();

    await opened().find("carlos-app-files .crumb.home");
    /** @type {HTMLElement} */ (document.querySelector("carlos-app-files .crumb.home")).click();
    await until(() => files.path.value === "" && files.entries.value.length > 0);
    await opened().settle();

    row("Downloads").dispatchEvent(new MouseEvent("dblclick", { bubbles: true, composed: true }));
    await until(() => files.path.value === "Downloads");
    await opened().settle();

    /** @type {HTMLElement} */ (row("notes.md")).click();
    await until(() => files.selected.value?.name === "notes.md");
    await opened().settle();

    const rename = await opened().find('carlos-app-files carlos-command-bar [part~=carlos-command-bar-item][aria-label="Rename"]');
    rename.click();
    await until(() => files.prompt.value?.title === "Rename");
    await opened().settle();

    const field = /** @type {HTMLInputElement} */ (document.querySelector("carlos-app-files .prompt-input input"));
    field.value = "renamed.md";
    field.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    await until(() => files.prompt.value?.value === "renamed.md");
    await opened().settle();

    const confirm = await opened().find("carlos-app-files .prompt-actions .fbtn.primary");
    confirm.click();
    await until(() => files.entries.value.some((entry) => entry.name === "renamed.md"));

    const search = /** @type {Element} */ (document.querySelector("carlos-app-files lc-search.files-search-field"));
    search.dispatchEvent(new CustomEvent("search-input", { detail: "invoice", bubbles: true, composed: true }));
    await until(() => files.filter.value === "invoice");
    await opened().settle();
    assert.equal(files.visible.value.length, 1);
    assert.equal(files.visible.value[0]?.name, "Invoice 2026-11.pdf");
  });
});
