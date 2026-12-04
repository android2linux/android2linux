import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import apps from "../src/controllers/apps.js";
import search from "../src/controllers/search.js";
import store from "../src/controllers/store.js";
import system from "../src/controllers/system.js";
import windows from "../src/controllers/windows.js";
import { act } from "../src/lib/actions.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

/** @param {() => boolean} test */
const waitFor = async (test) => {
  for (let at = 0; at < 150; at += 1) {
    if (test()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("the page did not get there in time");
};

describe("the Store on the demo backend", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", tiles: "dark" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("installs WhatsApp from its page with Pin to Start on, then lists it as installed", async () => {
    await act("apps.uninstall", { id: "whatsapp" });
    windows.open("store");
    const root = await opened().find("carlos-app-store .store-app");
    await waitFor(() => store.catalogue.value !== null);
    await opened().settle();
    assert.equal(root.dataset.place, "discover");

    const tile = await opened().find('carlos-app-store .store-tile[data-app-id="whatsapp"]', { timeout: 5000 });
    tile.click();
    await opened().settle();
    await opened().find("carlos-store-app-page");
    await opened().shows("web.whatsapp.com", { timeout: 5000 });

    const primary = await opened().find("carlos-store-app-page .store-btn.primary");
    primary.click();
    await opened().find("carlos-store-install .store-sheet");
    const pin = /** @type {HTMLElement | null} */ ((await opened().find('carlos-store-install [data-option="start"]')).querySelector("[role=\"switch\"]"));
    assert.equal(pin?.getAttribute("aria-checked"), "true");

    const confirm = await opened().find('carlos-store-install [data-action="confirm"]');
    confirm.click();
    await waitFor(() => apps.installed.value.some((entry) => entry.id === "whatsapp" && entry.start));
    store.closeApp();
    await opened().settle();

    const installed = await opened().find("carlos-app-store .store-pivots .segmented-option:nth-child(3)");
    installed.click();
    await opened().settle();
    await opened().find("carlos-store-installed");
    await opened().shows("Phone layout · notifications", { timeout: 5000 });
    assert.equal(store.sheet.value, null);
  });

  it("finds Excalidraw in the store from search", async () => {
    await act("apps.uninstall", { id: "excalidraw" });
    system.width.value = 390;
    search.open();
    search.query.value = "excal";
    await opened().settle();
    await opened().find("carlos-search");
    await opened().shows("From the store", { timeout: 5000 });
    await opened().shows("Excalidraw", { timeout: 5000 });
    assert.deepEqual(store.catalogue.value?.apps.map((app) => app.id).includes("excalidraw"), true);
  });
});
