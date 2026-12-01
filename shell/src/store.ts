/**
 * @file The Store's backend: the public catalogue of web apps, the apps this machine installed,
 * and what "Add a site" learns from a page. The catalogue is kept in ~/.cache while the installed
 * list lives in ~/.local/share, each written atomically. Every outside reach (the fetch, the
 * clock, the site-data cleaner) is a field, so tests run it against fakes.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { get as httpsGet } from "node:https";
import { homedir } from "node:os";
import { join } from "node:path";
import type { InstalledApp, StoreApp, StoreCatalogue } from "../contract.ts";

export const CATALOGUE_URL = "https://raw.githubusercontent.com/android2linux/android2linux/main/apps/catalogue.json";
const HOUR = 60 * 60 * 1000;
const PAGE_LIMIT = 2 * 1024 * 1024;
const MANIFEST_LIMIT = 256 * 1024;
const INSTALLED_ID = /^[a-z0-9-]{1,40}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

/** Fetch a text body over HTTPS, following redirects and refusing anything longer than `limit` bytes. */
export type FetchText = (url: string, limit: number) => Promise<string>;

export interface StoreOptions {
  /** The directory the installed list (`installed.json`) lives in. */
  dir: string;
  /** The catalogue cache file; defaults to ~/.cache/carlos/catalogue.json. */
  cache?: string;
  fetchText?: FetchText;
  clock?: () => number;
  emitInstalled?: (apps: InstalledApp[]) => void;
  /** Clear a site's stored data; failures are logged, not thrown. */
  clearSiteData?: (origin: string) => Promise<void>;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const recordOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

const stringsOf = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const list: string[] = [];
  for (const item of value) if (typeof item === "string") list.push(item);
  return list;
};

const finiteOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const isHttps = (value: string): boolean => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const copyCatalogue = (catalogue: StoreCatalogue): StoreCatalogue => ({
  apps: catalogue.apps.map((app) => ({ ...app, categories: [...app.categories] })),
  fetchedAt: catalogue.fetchedAt,
  offline: catalogue.offline,
});

const copyApps = (apps: InstalledApp[]): InstalledApp[] => apps.map((app) => ({ ...app }));

/** One catalogue row, from the network's snake_case or from the cache's camelCase. */
const storeAppOf = (value: unknown): StoreApp | null => {
  const item = recordOf(value);
  if (item === null) return null;
  const url = textOf(item["url"]);
  if (!isHttps(url)) return null;
  const id = textOf(item["id"]);
  if (id.length === 0) return null;
  const icon = textOf(item["icon_url"]) || textOf(item["iconUrl"]);
  return {
    id,
    name: textOf(item["name"]),
    description: textOf(item["description"]),
    url,
    iconUrl: icon,
    color: textOf(item["color"]),
    categories: stringsOf(item["categories"]),
    status: textOf(item["status"]),
    extension: item["extension"] === true,
    tested: textOf(item["tested"]),
  };
};

/** One installed app as the store may keep it; anything invalid is refused. */
const installedAppOf = (value: unknown, fallbackAddedAt: number): InstalledApp | null => {
  const item = recordOf(value);
  if (item === null) return null;
  const id = textOf(item["id"]);
  if (!INSTALLED_ID.test(id)) return null;
  const name = textOf(item["name"]).trim();
  if (name.length === 0 || name.length > 60) return null;
  const url = textOf(item["url"]);
  if (!isHttps(url)) return null;
  const iconUrl = textOf(item["iconUrl"]);
  if (iconUrl.length > 0 && !isHttps(iconUrl)) return null;
  const color = textOf(item["color"]);
  if (color.length > 0 && !COLOR.test(color)) return null;
  return {
    id,
    name,
    url,
    iconUrl,
    color,
    start: item["start"] === true,
    notifications: item["notifications"] === true,
    addedAt: finiteOf(item["addedAt"]) ?? fallbackAddedAt,
  };
};

/** Every `<link>` and `<meta>` tag's attributes, lowercased names. */
const tagAttributes = (tag: string): Map<string, string> => {
  const attributes = new Map<string, string>();
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of tag.matchAll(pattern)) {
    const name = (match[1] ?? "").toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (name.length > 0 && !attributes.has(name)) attributes.set(name, value);
  }
  return attributes;
};

const tags = (html: string, name: string): string[] => {
  const found: string[] = [];
  const pattern = new RegExp("<" + name + "\\b[^>]*>", "gi");
  for (const match of html.matchAll(pattern)) found.push(match[0]);
  return found;
};

const relOf = (attributes: Map<string, string>): string[] =>
  (attributes.get("rel") ?? "").toLowerCase().split(/\s+/).filter((token) => token.length > 0);

const decodeEntities = (text: string): string =>
  text
    .replace(/&#(\d+);/g, (_all, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/&#x([0-9a-f]+);/gi, (_all, digits: string) => String.fromCodePoint(parseInt(digits, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

const titleOf = (html: string): string => {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match === null ? "" : decodeEntities((match[1] ?? "").trim()).trim();
};

/** A href made absolute against the page; "" unless it stays HTTPS. */
const absoluteHttps = (base: string, href: string): string => {
  if (href.length === 0) return "";
  try {
    const url = new URL(href, base);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
};

/** "#rgb", "#rgba", "#rrggbb" and "#rrggbbaa" as "#rrggbb"; anything else "". */
const normaliseColor = (value: string): string => {
  const text = value.trim().toLowerCase();
  const match = /^#([0-9a-f]{3,8})$/.exec(text);
  if (match === null) return "";
  const digits = match[1] ?? "";
  if (digits.length === 3 || digits.length === 4) {
    return "#" + digits[0] + digits[0] + digits[1] + digits[1] + digits[2] + digits[2];
  }
  if (digits.length === 6 || digits.length === 8) return "#" + digits.slice(0, 6);
  return "";
};

const sizeOf = (sizes: string): number | null => {
  let best: number | null = null;
  for (const token of sizes.toLowerCase().split(/\s+/)) {
    const match = /^(\d+)x(\d+)$/.exec(token);
    if (match === null) continue;
    const width = Number(match[1]);
    const height = Number(match[2]);
    const size = Math.max(width, height);
    if (best === null || size > best) best = size;
  }
  return best;
};

/** The manifest icon whose size is closest to 192 px, made absolute; "" when there is none. */
const manifestIcon = (manifest: Record<string, unknown>, base: string): string => {
  const icons = Array.isArray(manifest["icons"]) ? manifest["icons"] : [];
  let chosen = "";
  let closest = Number.POSITIVE_INFINITY;
  for (const entry of icons) {
    const icon = recordOf(entry);
    if (icon === null) continue;
    const src = textOf(icon["src"]);
    const url = absoluteHttps(base, src);
    if (url.length === 0) continue;
    const size = sizeOf(textOf(icon["sizes"]));
    if (size === null) {
      if (chosen.length === 0) chosen = url;
      continue;
    }
    const distance = Math.abs(size - 192);
    if (distance < closest) {
      closest = distance;
      chosen = url;
    }
  }
  return chosen;
};

const linkHref = (html: string, matchRel: (rel: string[]) => boolean): string => {
  for (const tag of tags(html, "link")) {
    const attributes = tagAttributes(tag);
    if (matchRel(relOf(attributes))) {
      const href = attributes.get("href") ?? "";
      if (href.length > 0) return href;
    }
  }
  return "";
};

const defaultFetchText: FetchText = (url, limit) =>
  new Promise((resolve, reject) => {
    const request = (target: string, redirects: number): void => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const fail = (error: unknown): void => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      const succeed = (body: string): void => {
        if (settled) return;
        settled = true;
        resolve(body);
      };
      let req: ReturnType<typeof httpsGet>;
      try {
        req = httpsGet(target, { headers: { "user-agent": "carlos-shell" } }, (response) => {
          const status = response.statusCode ?? 0;
          const location = response.headers.location;
          if (status >= 300 && status < 400 && typeof location === "string" && redirects < 5) {
            if (timer !== null) clearTimeout(timer);
            response.resume();
            const next = absoluteHttps(target, location);
            if (next.length === 0) {
              fail(new Error("the redirect left HTTPS"));
              return;
            }
            settled = true;
            request(next, redirects + 1);
            return;
          }
          if (status < 200 || status >= 300) {
            if (timer !== null) clearTimeout(timer);
            response.resume();
            fail(new Error("HTTP " + String(status)));
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > limit) {
              if (timer !== null) clearTimeout(timer);
              req.destroy(new Error("the answer is larger than " + String(limit) + " bytes"));
              return;
            }
            chunks.push(chunk);
          });
          response.on("end", () => {
            if (timer !== null) clearTimeout(timer);
            succeed(Buffer.concat(chunks).toString("utf8"));
          });
          response.on("error", (error: Error) => {
            if (timer !== null) clearTimeout(timer);
            fail(error);
          });
        });
      } catch (error) {
        fail(error);
        return;
      }
      timer = setTimeout(() => {
        req.destroy(new Error("the request timed out"));
      }, 10000);
      req.on("error", (error: Error) => {
        if (timer !== null) clearTimeout(timer);
        fail(error);
      });
    };
    request(url, 0);
  });

export class Store {
  dir: string;
  cacheFile: string;
  fetchText: FetchText;
  clock: () => number;
  private emitInstalled: ((apps: InstalledApp[]) => void) | null;
  private clearSiteData: ((origin: string) => Promise<void>) | null;
  private apps: InstalledApp[];
  private cached: StoreCatalogue | null;

  constructor(options: StoreOptions) {
    this.dir = options.dir;
    this.cacheFile = options.cache ?? join(homedir(), ".cache", "carlos", "catalogue.json");
    this.fetchText = options.fetchText ?? defaultFetchText;
    this.clock = options.clock ?? (() => Date.now());
    this.emitInstalled = options.emitInstalled ?? null;
    this.clearSiteData = options.clearSiteData ?? null;
    this.apps = this.loadInstalled();
    this.cached = this.loadCatalogue();
  }

  private installedFile(): string {
    return join(this.dir, "installed.json");
  }

  private loadInstalled(): InstalledApp[] {
    let text = "";
    try {
      text = readFileSync(this.installedFile(), "utf8");
    } catch {
      return [];
    }
    let value: unknown = null;
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      return [];
    }
    if (!Array.isArray(value)) return [];
    const apps: InstalledApp[] = [];
    for (const entry of value) {
      const app = installedAppOf(entry, 0);
      if (app !== null) apps.push(app);
    }
    return apps;
  }

  private saveInstalled(): void {
    try {
      mkdirSync(this.dir, { recursive: true });
      const temp = this.installedFile() + ".tmp";
      writeFileSync(temp, JSON.stringify(this.apps));
      renameSync(temp, this.installedFile());
    } catch (error) {
      process.stderr.write("carlos-shell: could not save the installed apps: " + messageOf(error) + "\n");
    }
  }

  private loadCatalogue(): StoreCatalogue | null {
    let text = "";
    try {
      text = readFileSync(this.cacheFile, "utf8");
    } catch {
      return null;
    }
    let value: unknown = null;
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      return null;
    }
    const item = recordOf(value);
    if (item === null) return null;
    const fetchedAt = finiteOf(item["fetchedAt"]);
    const raw = Array.isArray(item["apps"]) ? item["apps"] : [];
    if (fetchedAt === null) return null;
    const apps: StoreApp[] = [];
    for (const entry of raw) {
      const app = storeAppOf(entry);
      if (app !== null) apps.push(app);
    }
    return { apps, fetchedAt, offline: false };
  }

  private saveCatalogue(catalogue: StoreCatalogue): void {
    try {
      mkdirSync(join(this.cacheFile, ".."), { recursive: true });
      const temp = this.cacheFile + ".tmp";
      writeFileSync(temp, JSON.stringify({ apps: catalogue.apps, fetchedAt: catalogue.fetchedAt }));
      renameSync(temp, this.cacheFile);
    } catch (error) {
      process.stderr.write("carlos-shell: could not save the catalogue: " + messageOf(error) + "\n");
    }
  }

  private async fetchCatalogue(): Promise<StoreCatalogue> {
    const text = await this.fetchText(CATALOGUE_URL, PAGE_LIMIT);
    let value: unknown = null;
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      throw new Error("the catalogue was not JSON");
    }
    const item = recordOf(value);
    if (item === null || !Array.isArray(item["apps"])) throw new Error("the catalogue had no app list");
    const apps: StoreApp[] = [];
    for (const entry of item["apps"]) {
      const app = storeAppOf(entry);
      if (app !== null) apps.push(app);
    }
    return { apps, fetchedAt: this.clock(), offline: false };
  }

  /** The catalogue, from the hour's cache or the network; the last good copy when that fails. */
  async catalogue(refresh: boolean): Promise<StoreCatalogue> {
    const cached = this.cached;
    if (!refresh && cached !== null && this.clock() - cached.fetchedAt < HOUR) return copyCatalogue(cached);
    try {
      const fresh = await this.fetchCatalogue();
      this.cached = fresh;
      this.saveCatalogue(fresh);
      return copyCatalogue(fresh);
    } catch (error) {
      process.stderr.write("carlos-shell: the catalogue could not be fetched: " + messageOf(error) + "\n");
      if (cached !== null) return copyCatalogue({ ...cached, offline: true });
      return { apps: [], fetchedAt: 0, offline: true };
    }
  }

  list(): InstalledApp[] {
    return copyApps(this.apps);
  }

  private announce(): InstalledApp[] {
    const apps = this.list();
    if (this.emitInstalled !== null) this.emitInstalled(apps);
    return apps;
  }

  /** Add an app or replace the one with its id; an invalid app is refused unchanged. */
  installApp(input: unknown): InstalledApp[] {
    const existing = this.apps.find((app) => {
      const item = recordOf(input);
      return item !== null && textOf(item["id"]) === app.id;
    });
    const app = installedAppOf(input, existing !== undefined ? existing.addedAt : this.clock());
    if (app === null) return this.list();
    if (existing !== undefined) {
      app.addedAt = existing.addedAt;
      this.apps = this.apps.map((entry) => (entry.id === app.id ? app : entry));
    } else {
      this.apps.push(app);
    }
    this.saveInstalled();
    return this.announce();
  }

  /** Remove an app and clear the site's stored data; a failed clear is logged, not thrown. */
  uninstallApp(id: string): InstalledApp[] {
    const app = this.apps.find((entry) => entry.id === id);
    if (app === undefined) return this.list();
    this.apps = this.apps.filter((entry) => entry.id !== id);
    this.saveInstalled();
    if (this.clearSiteData !== null) {
      let origin = "";
      try {
        origin = new URL(app.url).origin;
      } catch {
        origin = "";
      }
      const clear = this.clearSiteData;
      if (origin.length > 0) {
        clear(origin).catch((error: unknown) => {
          process.stderr.write("carlos-shell: could not clear " + origin + ": " + messageOf(error) + "\n");
        });
      }
    }
    return this.announce();
  }

  /** Name, icon and colour of a site, from its manifest or the page itself; HTTPS only. */
  async inspectSite(url: string): Promise<StoreApp> {
    if (!isHttps(url)) throw new Error("a site must be an HTTPS address");
    const pageUrl = new URL(url).href;
    const html = await this.fetchText(pageUrl, PAGE_LIMIT);
    const host = new URL(pageUrl).hostname;
    const title = titleOf(html);

    let manifestUrl = "";
    let manifest: Record<string, unknown> | null = null;
    const manifestHref = linkHref(html, (rel) => rel.includes("manifest"));
    if (manifestHref.length > 0) {
      const resolved = absoluteHttps(pageUrl, manifestHref);
      if (resolved.length > 0) {
        manifestUrl = resolved;
        try {
          const text = await this.fetchText(resolved, MANIFEST_LIMIT);
          manifest = recordOf(JSON.parse(text) as unknown);
        } catch {
          manifest = null;
        }
      }
    }

    const manifestName = manifest === null ? "" : textOf(manifest["name"]).trim();
    const manifestShort = manifest === null ? "" : textOf(manifest["short_name"]).trim();
    const name = manifestName || manifestShort || title || host;

    let icon = manifest === null ? "" : manifestIcon(manifest, manifestUrl);
    if (icon.length === 0) {
      const apple = linkHref(html, (rel) => rel.includes("apple-touch-icon"));
      if (apple.length > 0) icon = absoluteHttps(pageUrl, apple);
    }
    if (icon.length === 0) {
      const favicon = linkHref(html, (rel) => rel.includes("icon"));
      if (favicon.length > 0) icon = absoluteHttps(pageUrl, favicon);
    }

    let color = manifest === null ? "" : textOf(manifest["theme_color"]);
    if (color.length === 0) {
      for (const tag of tags(html, "meta")) {
        const attributes = tagAttributes(tag);
        if ((attributes.get("name") ?? "").toLowerCase() !== "theme-color") continue;
        color = attributes.get("content") ?? "";
        if (color.length > 0) break;
      }
    }

    return {
      id: host.replace(/\./g, "-").slice(0, 40),
      name,
      description: "",
      url: pageUrl,
      iconUrl: icon,
      color: normaliseColor(color),
      categories: [],
      status: "site",
      extension: false,
      tested: "",
    };
  }
}
