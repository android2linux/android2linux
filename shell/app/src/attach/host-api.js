/**
 * @file The page pieces of the host API (ARCHITECTURE.md, "The host API"): the client the app's
 * main world gets as `window.carlos`, the content script that relays its requests as token-prefixed
 * console lines, and the scripts that inject them. The channel's tables, parsing and answers stay
 * in lib/host-api.js.
 */

/**
 * The client's code: the main world's `window.carlos`. It sends `carlos-request` events and settles
 * each promise by id when a `carlos-response` arrives; `on` keeps listeners for `carlos-event` and,
 * for the battery, asks once so the shell knows to send it.
 */
export const CLIENT_CODE = `(() => {
  const pending = new Map();
  const listeners = new Map();
  let seq = 0;
  let info = null;
  const send = (method, args) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: resolve, reject: reject });
    window.dispatchEvent(new CustomEvent("carlos-request", { detail: JSON.stringify({ id: id, method: method, args: args === undefined ? [] : args }) }));
  });
  window.addEventListener("carlos-response", (event) => {
    let data;
    try { data = JSON.parse(event.detail); } catch (error) { return; }
    if (data === null || typeof data !== "object" || typeof data.id !== "number") return;
    const entry = pending.get(data.id);
    if (entry === undefined) return;
    pending.delete(data.id);
    if (data.ok === true) entry.resolve(data.value);
    else entry.reject(new Error(typeof data.error === "string" ? data.error : "the request failed"));
  }, true);
  window.addEventListener("carlos-event", (event) => {
    let data;
    try { data = JSON.parse(event.detail); } catch (error) { return; }
    if (data === null || typeof data !== "object" || typeof data.name !== "string") return;
    const set = listeners.get(data.name);
    if (set === undefined) return;
    for (const fn of [...set]) {
      try { fn(data.value); } catch (error) {}
    }
  }, true);
  const ready = send("app.info", []);
  ready.then((value) => {
    if (value !== null && typeof value === "object") info = value;
  }).catch(() => {});
  window.carlos = {
    present: true,
    ready: ready,
    can: (name) => info !== null && Array.isArray(info.capabilities) && info.capabilities.includes(name),
    request: (method, args) => send(method, args),
    on: (name, fn) => {
      const set = listeners.get(name) === undefined ? new Set() : listeners.get(name);
      listeners.set(name, set);
      set.add(fn);
      if (name === "system.battery" || name === "lock.lines" || name === "lock.glance" || name === "lock.music" || name === "home.lines" || name === "home.apps" || name === "home.music") send(name, []).then((value) => { if (set.has(fn)) fn(value); }).catch(() => {});
      return () => {
        set.delete(fn);
        if (set.size === 0) listeners.delete(name);
      };
    },
  };
})();`;

/**
 * The content script for a frame: it holds the token, injects the client into the main world (the
 * app's origin is plain http, so a script element's text is allowed), and relays each request as a
 * token-prefixed console line. It holds nothing else.
 * @param {string} token
 * @returns {string}
 */
export const contentScript = (token) => {
  const lines = [
    "(() => {",
    "  const token = " + JSON.stringify(token) + ";",
    "  const client = " + JSON.stringify(CLIENT_CODE) + ";",
    "  const inject = () => {",
    "    const script = document.createElement(\"script\");",
    "    script.textContent = client;",
    "    document.documentElement.append(script);",
    "    script.remove();",
    "  };",
    "  addEventListener(\"carlos-request\", (event) => {",
    "    if (typeof event.detail !== \"string\") return;",
    "    console.log(token + event.detail);",
    "  }, true);",
    "  if (document.documentElement) inject();",
    "  else addEventListener(\"DOMContentLoaded\", inject, { once: true });",
    "})();",
  ];
  return lines.join("\n");
};

/**
 * The scripts `addContentScripts` takes for a Light app's frame, on its origin.
 * @param {string} origin
 * @param {string} token
 * @returns {unknown[]}
 */
export const hostScripts = (origin, token) => {
  let pattern = "";
  try {
    pattern = new URL(origin).origin + "/*";
  } catch {
    return [];
  }
  return [{
    name: "carlos-host-api",
    js: { code: contentScript(token) },
    urlPatterns: [pattern],
    runAt: "document-start",
    allFrames: false,
    matchAboutBlank: false,
  }];
};
