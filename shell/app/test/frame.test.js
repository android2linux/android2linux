import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adapterScripts } from "../src/lib/frame.js";

describe("an installed app's adapter", () => {
  it("is empty without an adapter", () => {
    assert.deepEqual(adapterScripts("https://web.whatsapp.com/", null), []);
  });

  it("becomes content scripts on the entry's origin, with its runAt", () => {
    const scripts = adapterScripts("https://web.whatsapp.com/", { css: "body{}", js: "boot()", runAt: "document-start" });
    assert.deepEqual(scripts, [
      { name: "carlos-app-adapter-css", css: { code: "body{}" }, urlPatterns: ["https://web.whatsapp.com/*"], runAt: "document-start" },
      { name: "carlos-app-adapter-js", js: { code: "boot()" }, urlPatterns: ["https://web.whatsapp.com/*"], runAt: "document-start" },
    ]);
  });

  it("keeps only the parts that have code, at document-idle by default", () => {
    const scripts = adapterScripts("https://example.com/app", { css: "", js: "go()", runAt: "document-idle" });
    assert.deepEqual(scripts, [
      { name: "carlos-app-adapter-js", js: { code: "go()" }, urlPatterns: ["https://example.com/*"], runAt: "document-idle" },
    ]);
  });

  it("is empty when the entry is not a URL", () => {
    assert.deepEqual(adapterScripts("not a url", { css: "x", js: "y", runAt: "document-idle" }), []);
  });
});
