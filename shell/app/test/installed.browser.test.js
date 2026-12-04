import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import apps from "../src/controllers/apps.js";
import start from "../src/controllers/start.js";
import windows from "../src/controllers/windows.js";
import { act } from "../src/lib/actions.js";
import { backend } from "../src/lib/backend/index.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

/**
 * @param {() => boolean} done
 * @param {number} [timeout]
 * @returns {Promise<void>}
 */
const until = async (done, timeout = 3000) => {
  const end = Date.now() + timeout;
  while (!done()) {
    if (Date.now() >= end) throw new Error("the page did not get there in time");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

describe("an installed app is an app", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", tiles: "dark" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("installs with a tile on Start, opens from All apps, and closes when uninstalled", async () => {
    const catalogue = await backend().call.storeCatalogue(false);
    const whatsapp = catalogue.apps.find((entry) => entry.id === "whatsapp");
    assert.ok(whatsapp !== undefined);
    await act("apps.install", { app: /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (whatsapp)), choice: { granted: ["notifications"], start: true, notifications: false } });
    await opened().find('carlos-start carlos-tile-door[aria-label="WhatsApp"]');
    assert.equal(apps.byId("whatsapp")?.name, "WhatsApp");

    start.showList();
    await opened().settle();
    const row = [...document.querySelectorAll("carlos-start .start-page-list lc-list-row.app [part~=lc-list-row-row]")].find((button) => button.textContent?.includes("WhatsApp"));
    assert.ok(row instanceof HTMLElement);
    row.click();
    await opened().find('.fwin[data-app="app:whatsapp"] carlos-app-site');
    assert.equal(windows.front.value, "app:whatsapp");

    await act("apps.uninstall", { id: "whatsapp" });
    await until(() => document.querySelector('.fwin[data-app="app:whatsapp"]') === null);
    assert.equal(document.querySelector('.fwin[data-app="app:whatsapp"]'), null);
  });
});
