import assert from "node:assert/strict";
import test from "node:test";
import { follow, isLines, isMusic, lightThemeOf, whenCarlos } from "../index.js";
import { installDevCarlos } from "../dev.js";

test("checks the shapes carlOS sends", () => {
  assert.equal(isLines([{ kind: "next", label: "Next", text: "Flat", detail: "" }]), true);
  assert.equal(isLines([{ text: "no label" }]), false);
  assert.equal(isMusic({ title: "A", position: 3 }), true);
  assert.equal(isMusic({ title: "A" }), false);
});

test("waits for the client, and gives up after a while", async () => {
  assert.equal(await whenCarlos(30), null);
});

test("the stand-in answers, and follow takes the first answer and every event", async () => {
  const dev = installDevCarlos({ id: "x", name: "X", answers: { "lock.lines": () => [{ kind: "a", label: "A", text: "", detail: "" }] } });
  assert.notEqual(dev, null);
  const carlos = await whenCarlos(30);
  assert.notEqual(carlos, null);
  /** @type {unknown[]} */
  const seen = [];
  const stop = await follow(/** @type {import("../index.js").Carlos} */ (carlos), { method: "lock.lines", event: "lock.lines", take: (value) => seen.push(value) });
  dev?.emit("lock.lines", []);
  stop();
  dev?.emit("lock.lines", ["late"]);
  assert.equal(seen.length, 2);
  assert.deepEqual(await carlos?.request("app.info"), { id: "x", name: "X", version: "dev", capabilities: [] });
});

test("a look's theme becomes a Light theme object", () => {
  const theme = lightThemeOf({ id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#dad8d6", accent: "#f3ead8", font: "Selawik", fontUrl: "" });
  const colours = { canvas: { background: "#2457c5" }, text: { color: "#f3ead8", secondary: "#dad8d6" }, color: { primary: "#f3ead8" } };
  assert.deepEqual(theme, { name: "carlos-cobalt", ...colours, dark: colours });
});
