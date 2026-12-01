import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraLabel, nextCamera, unwrapScriptResult } from "../src/lib/camera.js";

/** @typedef {import("../../contract.ts").Cameras} Cameras */

/** @type {Cameras} */
const two = { current: "ultrawide", cameras: [{ id: "ultrawide", label: "Ultrawide · 8 MP" }, { id: "macro", label: "Macro · 5 MP" }] };

test("cameraLabel names the camera in use, or Camera when there is none", () => {
  assert.equal(cameraLabel(two), "Ultrawide · 8 MP");
  assert.equal(cameraLabel({ current: "", cameras: two.cameras }), "Camera");
  assert.equal(cameraLabel({ current: "", cameras: [] }), "Camera");
});

test("nextCamera wraps around the list and hides with fewer than two", () => {
  assert.deepEqual(nextCamera(two), { id: "macro", label: "Macro · 5 MP" });
  assert.deepEqual(nextCamera({ current: "macro", cameras: two.cameras }), { id: "ultrawide", label: "Ultrawide · 8 MP" });
  assert.equal(nextCamera({ current: "macro", cameras: [two.cameras[1]] }), null);
  assert.equal(nextCamera({ current: "", cameras: [] }), null);
});

test("unwrapScriptResult digs through arrays and result wrappers", () => {
  assert.equal(unwrapScriptResult("ok"), "ok");
  assert.equal(unwrapScriptResult(["ok"]), "ok");
  assert.equal(unwrapScriptResult({ result: "ok" }), "ok");
  assert.equal(unwrapScriptResult([{ result: ["ok"] }]), "ok");
  assert.equal(unwrapScriptResult(undefined), undefined);
});
