import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampZoom, parseUnread, resolveIcon, siteForHost } from "../src/lib/browser.js";

describe("siteForHost", () => {
  it("finds the pinned site for a host and its www name", () => {
    assert.deepEqual(siteForHost("web.whatsapp.com"), { id: "whatsapp", name: "WhatsApp", url: "https://web.whatsapp.com" });
    assert.deepEqual(siteForHost("www.instagram.com"), { id: "instagram", name: "Instagram", url: "https://www.instagram.com" });
  });

  it("is null for a site that is not pinned", () => {
    assert.equal(siteForHost("example.com"), null);
    assert.equal(siteForHost(""), null);
  });
});

describe("parseUnread", () => {
  it("reads a leading count, with or without a plus", () => {
    assert.equal(parseUnread("(3) WhatsApp"), 3);
    assert.equal(parseUnread(" (12+) Instagram"), 12);
  });

  it("is zero for a title without one", () => {
    assert.equal(parseUnread("WhatsApp"), 0);
    assert.equal(parseUnread("(many) x"), 0);
  });
});

describe("resolveIcon", () => {
  it("makes a page icon absolute and falls back to favicon.ico", () => {
    assert.equal(resolveIcon("/icon.png", "https://example.com/a"), "https://example.com/icon.png");
    assert.equal(resolveIcon("", "https://example.com/a"), "https://example.com/favicon.ico");
    assert.equal(resolveIcon("", "not a url"), "");
  });
});

describe("clampZoom", () => {
  it("keeps a tab's zoom between a quarter and five", () => {
    assert.equal(clampZoom(1.234), 1.23);
    assert.equal(clampZoom(0), 0.25);
    assert.equal(clampZoom(9), 5);
    assert.equal(clampZoom(Number.NaN), 1);
  });
});
