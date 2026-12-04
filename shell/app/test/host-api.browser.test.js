import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import apps from "../src/controllers/apps.js";
import { act } from "../src/lib/actions.js";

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

const lightApp = {
  id: "light-demo",
  kind: /** @type {const} */ ("light"),
  name: "Light Demo",
  description: "A Light app in a bundle.",
  icon: { name: "", url: "", file: "", text: "L", ink: false },
  color: "#4d5b70",
  categories: [],
  layouts: /** @type {("phone" | "desktop")[]} */ (["phone", "desktop"]),
  entry: "https://example.com/light-demo/",
  window: null,
  adapter: null,
  uses: ["system:battery", "notifications"],
  version: "1.0.0",
  lock: null,
  home: null,
  source: /** @type {const} */ ("catalogue"),
  tested: [],
};

describe("a Light app's window", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", tiles: "dark" }, stores: demoStores() });
  });

  after(async () => {
    await page?.stop();
  });

  it("shows the runs-on-carlOS card in a browser tab, and closes when uninstalled", async () => {
    await act("apps.install", { app: /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (lightApp)), choice: { granted: ["system:battery", "notifications"], start: false, notifications: false } });
    await until(() => apps.byId("light-demo") !== null);
    assert.equal(apps.open("light-demo"), true);
    await opened().find('.fwin[data-app="app:light-demo"] carlos-app-site');
    const card = await opened().find('.fwin[data-app="app:light-demo"] carlos-app-site .outside-card');
    assert.match(card.textContent ?? "", /runs on carlOS/);

    await act("apps.uninstall", { id: "light-demo" });
    await until(() => document.querySelector('.fwin[data-app="app:light-demo"]') === null);
    assert.equal(document.querySelector('.fwin[data-app="app:light-demo"]'), null);
  });
});
