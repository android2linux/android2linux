import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { colourFor, downloadIcon, downloadMeta, formatBytes, hostForTab, hostOf, isBlockedHost, letterFor, opensInFrame, shortcutFor } from "../src/lib/browser.js";

describe("hostOf", () => {
  it("reads the host name, lowercased", () => {
    assert.equal(hostOf("https://News.YCombinator.com/item?id=1"), "news.ycombinator.com");
    assert.equal(hostOf("http://10.0.2.2:8000/x"), "10.0.2.2");
  });

  it("is empty for what does not parse", () => {
    assert.equal(hostOf("not a url"), "");
    assert.equal(hostOf(""), "");
  });
});

describe("hostForTab", () => {
  it("names a tab by its host, else its URL, else New tab", () => {
    assert.equal(hostForTab("https://example.com/a"), "example.com");
    assert.equal(hostForTab("about:blank"), "about:blank");
    assert.equal(hostForTab(""), "New tab");
  });
});

describe("favicon letter and colour", () => {
  it("takes the first letter after www", () => {
    assert.equal(letterFor("https://www.github.com"), "G");
    assert.equal(letterFor(""), "");
  });

  it("gives a host a stable colour", () => {
    assert.equal(colourFor("https://example.com"), colourFor("https://example.com/other"));
    assert.match(colourFor("https://example.com"), /^#[0-9a-f]{6}$/);
  });
});

describe("formatBytes", () => {
  it("uses the largest whole unit", () => {
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(2048), "2.0 KiB");
    assert.equal(formatBytes(3 * 1024 * 1024), "3.0 MiB");
  });
});

describe("downloads", () => {
  it("names a file's mark", () => {
    assert.deepEqual(downloadIcon("a.zip"), ["archive", "#6a00ff"]);
    assert.deepEqual(downloadIcon("photo.jpg"), ["image", "#008a00"]);
    assert.deepEqual(downloadIcon("README"), ["doc", "#4d5b70"]);
  });

  it("says what a download is doing", () => {
    assert.equal(downloadMeta({ id: "1", url: "", file: "a.zip", state: "done", received: 2048, total: 0 }), "2.0 KiB · Saved");
    assert.equal(downloadMeta({ id: "1", url: "", file: "a.zip", state: "progress", received: 1024, total: 2048 }), "1.0 KiB of 2.0 KiB");
  });
});

describe("shortcutFor", () => {
  it("maps the browser's keys", () => {
    assert.equal(shortcutFor({ key: "l", ctrlKey: true }), "address");
    assert.equal(shortcutFor({ key: "T", ctrlKey: true }), "new-tab");
    assert.equal(shortcutFor({ key: "Tab", ctrlKey: true, shiftKey: true }), "previous-tab");
    assert.equal(shortcutFor({ key: "9", ctrlKey: true }), "last-tab");
    assert.equal(shortcutFor({ key: "ArrowLeft", altKey: true }), "back");
    assert.equal(shortcutFor({ key: "F5" }), "reload");
  });

  it("leaves other keys alone", () => {
    assert.equal(shortcutFor({ key: "a" }), "");
    assert.equal(shortcutFor({ key: "l" }), "");
  });
});

describe("isBlockedHost", () => {
  it("matches a host and its parent domains, but not its children", () => {
    const blocked = new Set(["example.com", "doubleclick.net"]);
    assert.equal(isBlockedHost("example.com", blocked), true);
    assert.equal(isBlockedHost("ads.example.com", blocked), true);
    assert.equal(isBlockedHost("tracker.doubleclick.net", blocked), true);
    assert.equal(isBlockedHost("notexample.com", blocked), false);
    assert.equal(isBlockedHost("example.org", blocked), false);
  });
});

describe("opensInFrame", () => {
  const hosts = ["lobste.rs", "en.wikipedia.org"];

  it("frames a site that allows it, and its subdomains", () => {
    assert.equal(opensInFrame("https://lobste.rs/t/linux", hosts), true);
    assert.equal(opensInFrame("https://en.wikipedia.org/wiki/Linux", hosts), true);
    assert.equal(opensInFrame("https://m.lobste.rs/", hosts), true);
  });

  it("does not frame a site it does not know", () => {
    assert.equal(opensInFrame("https://news.ycombinator.com/", hosts), false);
    assert.equal(opensInFrame("https://wikipedia.org/", hosts), false);
    assert.equal(opensInFrame("https://evil-lobste.rs/", hosts), false);
  });

  it("always frames an empty tab or a page that is not a web site", () => {
    assert.equal(opensInFrame("", hosts), true);
    assert.equal(opensInFrame("about:blank", hosts), true);
    assert.equal(opensInFrame("not a url", hosts), true);
  });
});
