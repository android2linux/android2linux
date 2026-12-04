import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import lockLook from "../src/controllers/lock-look.js";
import look from "../src/controllers/look.js";
import settings from "../src/controllers/settings.js";
import windows from "../src/controllers/windows.js";

/** @import { App } from "../../contract.ts" */

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

const opened = () => {
  if (page === null) throw new Error("the page is not open");
  return page;
};

/**
 * One option of a named choice (an lc-segmented): the radio with that text in the group so named.
 * @param {string} host
 * @param {string} group
 * @param {string} name
 * @returns {Promise<HTMLElement>}
 */
const option = async (host, group, name) => {
  const radiogroup = await opened().find(host + ' [role="radiogroup"][aria-label="' + group + '"]');
  const radio = [...radiogroup.querySelectorAll('[role="radio"]')].find((entry) => entry.textContent?.trim() === name);
  if (!(radio instanceof HTMLElement)) throw new Error("no option " + name + " in " + group);
  return radio;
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

/** @param {string} id @param {string} name @param {string} ground @returns {App} */
const lookRecord = (id, name, ground) => ({
  id,
  kind: "lockscreen",
  name,
  description: "",
  icon: { name: "", url: "", file: "", text: "", ink: false },
  color: ground,
  categories: [],
  layouts: ["phone"],
  entry: "bundle/",
  window: null,
  adapter: null,
  uses: [],
  version: "1.0.0",
  home: null,
  lock: { theme: "", mark: "mark.svg", preview: "preview.png" },
  source: "catalogue",
  tested: [],
});

const fallbackLooks = [
  lookRecord("lock-one", "One", "#2457c5"),
  lookRecord("lock-two", "Two", "#111111"),
];

describe("Settings' Lock screen page", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", tiles: "dark" }, stores: demoStores() });
    windows.open("settings");
    await opened().find("carlos-app-settings");
    settings.setPage("lock");
    await opened().find("carlos-settings-lock");
  });

  it("changes what the lock's messages show", async () => {
    const names = await option("carlos-settings-lock", "Messages", "Names");
    names.click();
    await until(() => lockLook.privacy.value.messages === "names");
    assert.equal(lockLook.privacy.value.messages, "names");
  });

});

describe("Settings' Look page", () => {
  before(async () => {
    settings.setPage("look");
    await opened().find("carlos-settings-look");
  });

  it("switches the layout, and with it the lock screen", async () => {
    if (lockLook.looks.value.length < 2) {
      lockLook.lockLooks.mutate(() => fallbackLooks.map((entry, index) => ({ ...entry, id: index === 0 ? "lock-mustache" : "lock-glance", name: index === 0 ? "Mustache" : "Glance" })));
      await opened().settle();
    }
    (await opened().find('carlos-settings-look [aria-label="Use Metro"]')).click();
    await until(() => look.layout.value.id === "metro");
    await until(() => lockLook.look.value?.id === "lock-glance");
    (await opened().find('carlos-settings-look [aria-label="Use Mustache"]')).click();
    await until(() => look.layout.value.id === "mustache" && lockLook.look.value?.id === "lock-mustache");
  });

  it("changes the theme of the whole page", async () => {
    (await opened().find('carlos-settings-look [aria-label="Palette"]')).click();
    await until(() => look.theme.value.id === "palette");
    await until(() => getComputedStyle(document.documentElement).getPropertyValue("--canvas-background").trim() === "#0abfbc");
    (await opened().find('carlos-settings-look [aria-label="Cobalt"]')).click();
    await until(() => look.theme.value.id === "cobalt");
  });

  it("picks a lock screen apart from the layout, and back", async () => {
    (await option("carlos-settings-look", "Lock screen", "Glance")).click();
    await until(() => lockLook.look.value?.id === "lock-glance" && look.layout.value.id === "mustache");
    (await option("carlos-settings-look", "Lock screen", "The layout's")).click();
    await until(() => lockLook.look.value?.id === "lock-mustache");
  });
});

after(async () => {
  await page?.stop();
});
