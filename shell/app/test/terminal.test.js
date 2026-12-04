import assert from "node:assert/strict";
import test from "node:test";
import { exitText, tokenOf } from "../src/lib/terminal.js";

test("tokenOf reads a theme token and falls back when empty", () => {
  const styles = { getPropertyValue: (/** @type {string} */ name) => (name === "--color-surface" ? " #1b1e26 " : "") };
  assert.equal(tokenOf(styles, "--color-surface", "#000"), "#1b1e26");
  assert.equal(tokenOf(styles, "--text-color", "#fff"), "#fff");
});

test("exitText names the shell's status", () => {
  assert.equal(exitText(0), "\r\n[process exited with status 0]\r\n");
  assert.equal(exitText(-1), "\r\n[process exited with status -1]\r\n");
});
