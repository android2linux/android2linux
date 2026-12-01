import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { CATALOGUE_URL, Store } from "../src/store.ts";
import type { FetchText, StoreOptions } from "../src/store.ts";
import type { InstalledApp, StoreApp } from "../contract.ts";

const HOUR = 60 * 60 * 1000;
const START = 1_700_000_000_000;

interface Clock {
  now: () => number;
  advance: (ms: number) => void;
  set: (value: number) => void;
}

interface Harness {
  root: string;
  share: string;
  cache: string;
  bodies: Map<string, string>;
  failures: Set<string>;
  calls: string[];
  clock: Clock;
  emitted: InstalledApp[][];
  cleared: string[];
  store: (overrides?: Partial<StoreOptions>) => Store;
}

const withStore = async (run: (harness: Harness) => Promise<void> | void): Promise<void> => {
  const root = mkdtempSync(join(tmpdir(), "carlos-store-"));
  try {
    const bodies = new Map<string, string>();
    const failures = new Set<string>();
    const calls: string[] = [];
    const fetchText: FetchText = async (url, _limit) => {
      calls.push(url);
      if (failures.has(url)) throw new Error("the fake could not fetch " + url);
      const body = bodies.get(url);
      if (body === undefined) throw new Error("no fake body for " + url);
      return body;
    };
    let time = START;
    const clock: Clock = {
      now: () => time,
      advance: (ms: number) => {
        time += ms;
      },
      set: (value: number) => {
        time = value;
      },
    };
    const emitted: InstalledApp[][] = [];
    const cleared: string[] = [];
    const share = join(root, "share");
    const cache = join(root, "cache", "catalogue.json");
    const defaults: StoreOptions = {
      dir: share,
      cache,
      fetchText,
      clock: clock.now,
      emitInstalled: (apps) => {
        emitted.push(apps);
      },
      clearSiteData: async (origin) => {
        cleared.push(origin);
      },
    };
    const harness: Harness = {
      root,
      share,
      cache,
      bodies,
      failures,
      calls,
      clock,
      emitted,
      cleared,
      store: (overrides = {}) => new Store({ ...defaults, ...overrides }),
    };
    await run(harness);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const catalogueBody = (apps: unknown[]): string => JSON.stringify({ apps });

const validApp = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "example",
  name: "Example",
  url: "https://example.org/",
  iconUrl: "https://example.org/icon.png",
  color: "#112233",
  start: false,
  notifications: false,
  addedAt: START,
  ...overrides,
});

const readInstalled = (harness: Harness): InstalledApp[] =>
  JSON.parse(readFileSync(join(harness.share, "installed.json"), "utf8")) as InstalledApp[];

const readCatalogue = (harness: Harness): unknown =>
  JSON.parse(readFileSync(harness.cache, "utf8")) as unknown;

describe("store catalogue", () => {
  it("fetches, maps the network's snake_case, drops bad rows and caches for an hour", async () => {
    await withStore(async (harness) => {
      harness.bodies.set(
        CATALOGUE_URL,
        catalogueBody([
          {
            id: "good",
            name: "Good",
            description: "A good app",
            url: "https://good.example/",
            icon_url: "https://good.example/icon.png",
            color: "#abcdef",
            categories: ["news", 7, "tools"],
            status: "stable",
            extension: true,
            tested: "yes",
          },
          { id: "insecure", name: "Insecure", url: "http://insecure.example/" },
          { id: "", name: "No id", url: "https://noid.example/" },
          { id: "nourl", name: "No url" },
        ]),
      );
      const store = harness.store();
      const catalogue = await store.catalogue(false);

      assert.deepEqual(harness.calls, [CATALOGUE_URL]);
      assert.equal(catalogue.offline, false);
      assert.equal(catalogue.fetchedAt, START);
      assert.deepEqual(catalogue.apps, [
        {
          id: "good",
          name: "Good",
          description: "A good app",
          url: "https://good.example/",
          iconUrl: "https://good.example/icon.png",
          color: "#abcdef",
          categories: ["news", "tools"],
          status: "stable",
          extension: true,
          tested: "yes",
        },
      ]);

      assert.ok(existsSync(harness.cache));
      const cached = readCatalogue(harness) as { apps: StoreApp[]; fetchedAt: number };
      assert.equal(cached.fetchedAt, START);
      assert.deepEqual(cached.apps, catalogue.apps);

      const rows = catalogue.apps;
      rows[0]!.name = "Changed by the caller";
      const again = await store.catalogue(false);
      assert.equal(harness.calls.length, 1, "a second call within the hour does not fetch");
      assert.equal(again.apps[0]?.name, "Good", "the answer is a copy");

      harness.clock.advance(30 * 60 * 1000);
      await store.catalogue(false);
      assert.equal(harness.calls.length, 1, "30 minutes later still uses the cache");

      harness.clock.set(START + 61 * 60 * 1000);
      await store.catalogue(false);
      assert.equal(harness.calls.length, 2, "past the hour it fetches again");

      await store.catalogue(true);
      assert.equal(harness.calls.length, 3, "refresh always fetches");
    });
  });

  it("falls back to the cached apps when a fetch fails", async () => {
    await withStore(async (harness) => {
      harness.bodies.set(
        CATALOGUE_URL,
        catalogueBody([{ id: "one", name: "One", url: "https://one.example/" }]),
      );
      const store = harness.store();
      const fresh = await store.catalogue(false);
      assert.equal(fresh.offline, false);

      harness.clock.advance(HOUR + 1);
      harness.failures.add(CATALOGUE_URL);
      const offline = await store.catalogue(false);
      assert.equal(offline.offline, true);
      assert.deepEqual(offline.apps, fresh.apps);
      assert.equal(offline.fetchedAt, fresh.fetchedAt);
    });
  });

  it("treats a non-JSON body and a body without an apps array as failures", async () => {
    await withStore(async (harness) => {
      harness.bodies.set(
        CATALOGUE_URL,
        catalogueBody([{ id: "one", name: "One", url: "https://one.example/" }]),
      );
      const store = harness.store();
      await store.catalogue(false);

      for (const body of ["not json at all", JSON.stringify({ other: [] }), JSON.stringify([])]) {
        harness.clock.advance(HOUR + 1);
        harness.bodies.set(CATALOGUE_URL, body);
        const answer = await store.catalogue(false);
        assert.equal(answer.offline, true, body);
        assert.equal(answer.apps.length, 1, body);
      }
    });
  });

  it("answers an empty offline catalogue when there is no cache", async () => {
    await withStore(async (harness) => {
      harness.failures.add(CATALOGUE_URL);
      const answer = await harness.store().catalogue(false);
      assert.deepEqual(answer, { apps: [], fetchedAt: 0, offline: true });
    });
  });

  it("reads the cached catalogue and the installed list back in a new Store", async () => {
    await withStore(async (harness) => {
      harness.bodies.set(
        CATALOGUE_URL,
        catalogueBody([{ id: "one", name: "One", url: "https://one.example/" }]),
      );
      const first = harness.store();
      const catalogue = await first.catalogue(false);
      first.installApp(validApp({ id: "kept", name: "Kept" }));

      harness.failures.add(CATALOGUE_URL);
      const second = harness.store();
      assert.deepEqual(second.list(), first.list());
      assert.deepEqual(second.list()[0]?.id, "kept");

      const reread = await second.catalogue(false);
      assert.equal(reread.offline, false);
      assert.deepEqual(reread.apps, catalogue.apps);
      assert.equal(reread.fetchedAt, catalogue.fetchedAt);
    });
  });
});

describe("store installApp", () => {
  it("adds a valid app, saves it, emits it and takes addedAt from the clock", async () => {
    await withStore((harness) => {
      const store = harness.store();
      const input = validApp({ id: "fresh", name: "Fresh", addedAt: undefined });
      delete input["addedAt"];
      const answer = store.installApp(input);

      assert.equal(answer.length, 1);
      assert.equal(answer[0]?.id, "fresh");
      assert.equal(answer[0]?.addedAt, START);
      assert.equal(harness.emitted.length, 1);
      assert.deepEqual(harness.emitted[0], answer);
      assert.deepEqual(readInstalled(harness), answer);
    });
  });

  it("replaces the same id but keeps the first addedAt", async () => {
    await withStore((harness) => {
      const store = harness.store();
      const first = store.installApp(validApp({ id: "same", name: "First" }));
      const firstAddedAt = first[0]!.addedAt;

      harness.clock.advance(5000);
      const replaced = store.installApp(
        validApp({ id: "same", name: "Second", addedAt: START + 999999 }),
      );
      assert.equal(replaced.length, 1);
      assert.equal(replaced[0]?.name, "Second");
      assert.equal(replaced[0]?.addedAt, firstAddedAt);
      assert.deepEqual(readInstalled(harness), replaced);
      assert.equal(harness.emitted.length, 2);
    });
  });

  it("refuses invalid apps and leaves the list unchanged", async () => {
    await withStore((harness) => {
      const store = harness.store();
      store.installApp(validApp({ id: "keep", name: "Keep" }));
      const before = store.list();
      const savedBefore = readInstalled(harness);
      const emittedBefore = harness.emitted.length;

      const invalid: unknown[] = [
        null,
        "an app",
        42,
        [],
        validApp({ id: "Uppercase" }),
        validApp({ id: "has spaces" }),
        validApp({ id: "x".repeat(41) }),
        validApp({ name: "" }),
        validApp({ name: "   " }),
        validApp({ name: "n".repeat(61) }),
        validApp({ url: "http://example.org/" }),
        validApp({ iconUrl: "http://example.org/icon.png" }),
        validApp({ color: "red" }),
        validApp({ color: "#12345" }),
        validApp({ color: "#1234567" }),
      ];
      for (const input of invalid) {
        const answer = store.installApp(input);
        assert.deepEqual(answer, before);
      }

      assert.deepEqual(store.list(), before);
      assert.deepEqual(readInstalled(harness), savedBefore);
      assert.equal(harness.emitted.length, emittedBefore, "a refused app is not announced");
    });
  });
});

describe("store uninstallApp", () => {
  it("removes the app, saves, emits and clears its origin", async () => {
    await withStore((harness) => {
      const store = harness.store();
      store.installApp(validApp({ id: "gone", url: "https://example.org/path" }));
      const answer = store.uninstallApp("gone");

      assert.deepEqual(answer, []);
      assert.deepEqual(readInstalled(harness), []);
      assert.equal(harness.emitted.length, 2);
      assert.deepEqual(harness.emitted[1], []);
      assert.deepEqual(harness.cleared, ["https://example.org"]);
    });
  });

  it("does not throw when clearing the site data rejects", async () => {
    await withStore(async (harness) => {
      const store = harness.store({
        clearSiteData: async (origin) => {
          harness.cleared.push(origin);
          throw new Error("the cleaner failed");
        },
      });
      store.installApp(validApp({ id: "gone", url: "https://example.org/path" }));

      let answer: InstalledApp[] = [];
      assert.doesNotThrow(() => {
        answer = store.uninstallApp("gone");
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.deepEqual(answer, []);
      assert.deepEqual(harness.cleared, ["https://example.org"]);
    });
  });

  it("changes nothing for an unknown id and does not clear anything", async () => {
    await withStore((harness) => {
      const store = harness.store();
      store.installApp(validApp({ id: "keep" }));
      const before = store.list();
      const emittedBefore = harness.emitted.length;
      const answer = store.uninstallApp("missing");
      assert.deepEqual(answer, before);
      assert.deepEqual(store.list(), before);
      assert.equal(harness.emitted.length, emittedBefore);
      assert.deepEqual(harness.cleared, []);
    });
  });
});

describe("store inspectSite", () => {
  it("rejects a non-HTTPS address", async () => {
    await withStore(async (harness) => {
      const store = harness.store();
      await assert.rejects(store.inspectSite("http://example.org/"), /HTTPS/);
      await assert.rejects(store.inspectSite("not a url"), /HTTPS/);
      assert.deepEqual(harness.calls, [], "it does not fetch a non-HTTPS site");
    });
  });

  it("reads the manifest's name, closest icon and colour", async () => {
    await withStore(async (harness) => {
      const page = "https://example.org/page";
      harness.bodies.set(
        page,
        '<html><head><link rel="manifest" href="/m.json"><title>Page title</title></head></html>',
      );
      harness.bodies.set(
        "https://example.org/m.json",
        JSON.stringify({
          name: "Manifest Name",
          theme_color: "#abc",
          icons: [
            { src: "/i-512.png", sizes: "512x512" },
            { src: "/i-192.png", sizes: "192x192" },
            { src: "/i-96.png", sizes: "96x96" },
          ],
        }),
      );
      const store = harness.store();
      const answer = await store.inspectSite(page);

      assert.equal(answer.name, "Manifest Name");
      assert.equal(answer.iconUrl, "https://example.org/i-192.png");
      assert.equal(answer.color, "#aabbcc");
      assert.equal(answer.url, page);
      assert.equal(answer.status, "site");
      assert.deepEqual(harness.calls, [page, "https://example.org/m.json"]);
    });
  });

  it("resolves a relative manifest icon against the manifest's own URL", async () => {
    await withStore(async (harness) => {
      const page = "https://example.org/page";
      harness.bodies.set(page, '<link rel="manifest" href="sub/m.json">');
      harness.bodies.set(
        "https://example.org/sub/m.json",
        JSON.stringify({
          name: "Sub",
          icons: [
            { src: "icons/192.png", sizes: "192x192" },
            { src: "icons/512.png", sizes: "512x512" },
          ],
        }),
      );
      const answer = await harness.store().inspectSite(page);
      assert.equal(answer.iconUrl, "https://example.org/sub/icons/192.png");
    });
  });

  it("normalises an eight-digit manifest colour", async () => {
    await withStore(async (harness) => {
      const page = "https://example.org/page";
      harness.bodies.set(page, '<link rel="manifest" href="/m.json">');
      harness.bodies.set(
        "https://example.org/m.json",
        JSON.stringify({ name: "Eight", theme_color: "#11223380", icons: [] }),
      );
      const answer = await harness.store().inspectSite(page);
      assert.equal(answer.color, "#112233");
    });
  });

  it("falls back to apple-touch-icon, then rel=icon, then the title, then the host", async () => {
    await withStore(async (harness) => {
      const store = harness.store();

      harness.bodies.set(
        "https://example.org/a",
        '<link rel="apple-touch-icon" href="/apple.png"><link rel="icon" href="/favicon.png"><title>Title A</title>',
      );
      const apple = await store.inspectSite("https://example.org/a");
      assert.equal(apple.iconUrl, "https://example.org/apple.png");
      assert.equal(apple.name, "Title A");

      harness.bodies.set(
        "https://example.org/b",
        '<link rel="icon" href="/favicon.png"><title>Title B</title>',
      );
      const favicon = await store.inspectSite("https://example.org/b");
      assert.equal(favicon.iconUrl, "https://example.org/favicon.png");

      harness.bodies.set("https://example.org/c", "<title>Tom &amp; Jerry &#65;</title>");
      const titled = await store.inspectSite("https://example.org/c");
      assert.equal(titled.name, "Tom & Jerry A");
      assert.equal(titled.iconUrl, "");

      harness.bodies.set("https://example.org/d", "<html><body>no title here</body></html>");
      const untitled = await store.inspectSite("https://example.org/d");
      assert.equal(untitled.name, "example.org");
      assert.equal(untitled.iconUrl, "");
    });
  });

  it("ignores an icon that resolves to plain HTTP", async () => {
    await withStore(async (harness) => {
      const page = "https://example.org/page";
      harness.bodies.set(
        page,
        '<link rel="apple-touch-icon" href="http://example.org/apple.png"><link rel="icon" href="http://example.org/favicon.png"><title>Still Named</title>',
      );
      const answer = await harness.store().inspectSite(page);
      assert.equal(answer.iconUrl, "");
      assert.equal(answer.name, "Still Named");
    });
  });

  it("uses the page's meta theme-color when the manifest has none", async () => {
    await withStore(async (harness) => {
      const page = "https://example.org/page";
      harness.bodies.set(
        page,
        '<meta name="theme-color" content="#ABCDEF"><title>Meta</title>',
      );
      const meta = await harness.store().inspectSite(page);
      assert.equal(meta.color, "#abcdef");

      harness.bodies.set(
        "https://example.org/three",
        '<meta name="theme-color" content="#0f0"><title>Meta three</title>',
      );
      const three = await harness.store().inspectSite("https://example.org/three");
      assert.equal(three.color, "#00ff00");

      harness.bodies.set(
        "https://example.org/manifest-meta",
        '<link rel="manifest" href="/m.json"><meta name="theme-color" content="#123456">',
      );
      harness.bodies.set(
        "https://example.org/m.json",
        JSON.stringify({ name: "M", icons: [] }),
      );
      const fromMeta = await harness.store().inspectSite("https://example.org/manifest-meta");
      assert.equal(fromMeta.color, "#123456");
    });
  });
});
