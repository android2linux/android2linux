import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { openPage } from "@lightstart/app/web/test";
import { demoStores } from "./fixtures/demo-worker.js";
import manifest from "../.light/app.js";
import device from "../src/controllers/device.js";
import power from "../src/controllers/power.js";
import preferences from "../src/controllers/preferences.js";
import system from "../src/controllers/system.js";

/** @type {Awaited<ReturnType<typeof openPage>> | null} */
let page = null;

/**
 * @param {() => boolean} done
 * @returns {Promise<void>}
 */
const until = async (done) => {
  const end = Date.now() + 3000;
  while (!done()) {
    if (Date.now() >= end) throw new Error("the page did not get there in time");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

/** @param {"yes" | "no" | "unknown"} charging */
const battery = (charging) => {
  device.readings.battery.value = { value: { present: true, level: 80, charging }, error: "" };
};

describe("Stay awake while charging", () => {
  before(async () => {
    page = await openPage(manifest, { args: { backend: "demo", setup: "skip", boot: "fast" }, stores: demoStores() });
    system.width.value = 390;
  });

  after(async () => {
    await preferences.save({ stayAwake: false });
    await page?.stop();
    page = null;
  });

  it("keeps the screen's idle timer off while the switch is on and the battery charges", async () => {
    await preferences.save({ stayAwake: false });
    await until(() => !power.stayAwake.value);
    battery("yes");
    power.rearm();
    assert.notEqual(power._idle, null, "off: the idle timer runs");

    await power.setStayAwake(true);
    await until(() => power.awake.value);
    power.rearm();
    assert.equal(power._idle, null, "on and charging: no idle timer");

    battery("no");
    await until(() => !power.awake.value);
    power.rearm();
    assert.notEqual(power._idle, null, "on, unplugged: the idle timer runs again");
  });
});
