/**
 * @file Which sites a page may show inside an iframe, checked once and written to
 * src/lib/frameable.js. In a plain browser tab (the web demo) the browser app has only iframes, and a
 * site that sends `X-Frame-Options` or a `frame-ancestors` policy refuses to be shown in one; the
 * app opens such a site in a new tab instead of framing it (on carlOS itself controlled frames show
 * every site). The sites checked are the catalog's and a few that suit the demo. Run from shell/app:
 * `node scripts/frameable.mjs`.
 */
import { writeFileSync } from "node:fs";
import { APPS_AND_SITES } from "../src/lib/catalog.js";

const CANDIDATES = ["https://en.wikipedia.org/wiki/Linux", "https://www.openstreetmap.org", "https://example.com"];
const AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0 Safari/537.36";

const urls = [...new Set([...APPS_AND_SITES.flatMap((entry) => (entry.url === undefined ? [] : [entry.url])), ...CANDIDATES])];

const refuses = (headers) => {
  const frameOptions = headers.get("x-frame-options");
  const policy = headers.get("content-security-policy") ?? "";
  return (frameOptions !== null && frameOptions.trim() !== "") || /frame-ancestors/i.test(policy);
};

const allowed = [];
for (const url of urls) {
  try {
    const response = await fetch(url, { headers: { "user-agent": AGENT }, redirect: "follow", signal: AbortSignal.timeout(15000) });
    const host = new URL(response.url).hostname;
    const verdict = refuses(response.headers) ? "refuses" : "allows";
    console.log(verdict.padEnd(8), host);
    if (verdict === "allows") allowed.push(host);
  } catch (error) {
    console.log("unknown ", url, String(error));
  }
}

const hosts = [...new Set(allowed)].sort();
writeFileSync(new URL("../src/lib/frameable.js", import.meta.url), `/**
 * @file The sites a page may show inside an iframe, written by scripts/frameable.mjs from their
 * headers (no X-Frame-Options, no frame-ancestors). Do not edit: run the script again.
 */

/** Hosts that allow being framed. */
export const FRAMEABLE_HOSTS = Object.freeze(${JSON.stringify(hosts)});
`);
console.log("wrote src/lib/frameable.js:", hosts.join(", "));
