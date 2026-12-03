import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import manifest from "../.light/app.js";
import lockLook from "../src/controllers/lock-look.js";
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

/** @param {string} id @param {string} name @param {string} ground @param {string} ink @returns {App} */
const lookRecord = (id, name, ground, ink) => ({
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
  lock: {
    themes: [{ id: "one", name: "One", ground, ink, inkDim: ink, accent: ink }],
    defaultTheme: "one",
    mark: "mark.svg",
    preview: "preview.png",
  },
  source: "catalogue",
  tested: [],
});

const fallbackLooks = [
  lookRecord("lock-one", "One", "#2457c5", "#f4ecd8"),
  lookRecord("lock-two", "Two", "#111111", "#eeeeee"),
];

describe("Settings' Lock screen page", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast", theme: "dark" } });
    windows.open("settings");
    await opened().find("carlos-app-settings");
    settings.setPage("lock");
    await opened().find("carlos-settings-lock");
  });

  after(async () => {
    await page?.stop();
  });

  it("changes what the lock's messages show", async () => {
    const names = await opened().find('carlos-settings-lock [aria-label="Messages: Names"]');
    names.click();
    await until(() => lockLook.privacy.value.messages === "names");
    assert.equal(lockLook.privacy.value.messages, "names");
  });

  it("chooses a look when one is listed", async () => {
    const listed = lockLook.looks.value;
    const looks = listed.length > 1 ? listed : fallbackLooks;
    if (listed.length < 2) {
      lockLook.looks.value = looks;
      await opened().settle();
    }
    const target = looks.find((look) => look.id !== lockLook.look.value?.id) ?? looks[looks.length - 1];
    const button = await opened().find('carlos-settings-lock [aria-label="Use ' + target.name + '"]');
    button.click();
    await until(() => lockLook.look.value?.id === target.id);
    assert.equal(lockLook.look.value?.id, target.id);
  });
});
