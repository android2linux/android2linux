import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fallbackMetadata } from "../src/app.ts";

describe("fallbackMetadata", () => {
  it("names Chromium's version from the user agent and never the ControlledFrame brand", () => {
    const ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36";
    const metadata = fallbackMetadata(ua);
    const text = JSON.stringify(metadata);
    assert.equal(text.includes("ControlledFrame"), false);
    assert.deepEqual(metadata["brands"], [{ brand: "Chromium", version: "157" }, { brand: "Not_A Brand", version: "24" }]);
    assert.equal(metadata["platform"], "Linux");
    assert.equal(metadata["architecture"], "x86");
    assert.equal(fallbackMetadata(ua.replace("x86_64", "aarch64"))["architecture"], "arm");
  });
});
