import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import apps from "../src/controllers/apps.js";
import settings from "../src/controllers/settings.js";
import start from "../src/controllers/start.js";
import windows from "../src/controllers/windows.js";
import { settingsPages } from "../src/slots.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

describe("the page's slots", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", tiles: "dark" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("lists every shell app from the apps slot in All apps", async () => {
    const shell = apps.shell.value;
    assert.ok(shell.length > 0);
    start.showList();
    await opened().settle();
    const text = [...document.querySelectorAll("carlos-start .start-page-list lc-list-row.app")].map((row) => row.textContent?.trim() ?? "");
    for (const app of shell) assert.ok(text.some((row) => row.includes(app.name)), app.name + " is in All apps");
  });

  it("opens each Settings page through the settings-pages slot", async () => {
    const pages = settingsPages.items.value;
    assert.ok(pages.length > 0);
    windows.open("settings");
    await opened().find("carlos-app-settings");
    for (const entry of pages) {
      settings.setPage(entry.id);
      await opened().settle();
      assert.ok(document.querySelector("carlos-app-settings " + entry.view) !== null, entry.view);
    }
  });
});
