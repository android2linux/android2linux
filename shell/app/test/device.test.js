import assert from "node:assert/strict";
import test from "node:test";
import { batteryShown, cellShown, wifiUp } from "../src/lib/device.js";

/** @import { Battery, Modem, Network } from "../../contract.ts" */

/**
 * @template T
 * @param {object} value
 * @returns {T}
 */
const as = (value) => /** @type {T} */ (/** @type {unknown} */ (value));

test("the battery shows its level, charging and low under 15% unless charging", () => {
  assert.equal(batteryShown(undefined), null);
  assert.equal(batteryShown(/** @type {Battery} */ (as({ present: false, level: 0, charging: "no" }))), null);
  assert.deepEqual(batteryShown(/** @type {Battery} */ (as({ present: true, level: 12, charging: "no" }))), { level: 12, charging: false, low: true });
  assert.deepEqual(batteryShown(/** @type {Battery} */ (as({ present: true, level: 12, charging: "yes" }))), { level: 12, charging: true, low: false });
});

test("the cell signal is four bars", () => {
  assert.equal(cellShown(undefined), null);
  assert.deepEqual(cellShown(/** @type {Modem} */ (as({ present: true, signal: 80, tech: "lte", data: true }))), { bars: 4, tech: "lte", data: true });
  assert.deepEqual(cellShown(/** @type {Modem} */ (as({ present: true, signal: 10, tech: 3, data: false }))), { bars: 1, tech: "", data: false });
});

test("Wi-Fi is up when a wireless link is", () => {
  assert.equal(wifiUp(undefined), false);
  assert.equal(wifiUp(/** @type {Network} */ (as({ interfaces: [{ kind: "wireless", state: "routable" }] }))), true);
  assert.equal(wifiUp(/** @type {Network} */ (as({ interfaces: [{ kind: "ethernet", state: "routable" }] }))), false);
});
