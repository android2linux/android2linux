/**
 * @file The channel between an installed Light app and the shell (ARCHITECTURE.md, "The host API").
 * The app dispatches `carlos-request` CustomEvents carrying JSON; a document-start content script
 * in an isolated world holds a per-frame token and relays each one through the console; the shell
 * answers with `executeScript` code that dispatches `carlos-response`, and sends `carlos-event` for
 * changes the app subscribed to. This module builds both pieces of code, reads token-prefixed
 * messages, and holds the method and capability tables. The arguments themselves are checked here
 * too, so no app value reaches the backend unchecked.
 */

export const REQUEST_EVENT = "carlos-request";
export const RESPONSE_EVENT = "carlos-response";
export const EVENT_EVENT = "carlos-event";

export const MAX_TITLE = 120;
export const MAX_BODY = 300;

/**
 * Every method an app may call, and the capability it needs from the app's `granted` list
 * (null when it needs none).
 * @type {Readonly<Record<string, string | null>>}
 */
export const CAPABILITIES = Object.freeze({
  "app.info": null,
  "system.battery": "system:battery",
  "system.network": "system:network",
  "notify": "notifications",
  "lock.info": null,
  "lock.lines": null,
  "lock.glance": null,
  "lock.unlock": null,
  "lock.opened": null,
  "lock.shown": null,
  "lock.music": null,
  "lock.music.toggle": null,
  "lock.music.next": null,
  "lock.music.previous": null,
  "home.info": null,
  "home.lines": null,
  "home.apps": null,
  "home.music": null,
  "home.music.toggle": null,
  "home.music.next": null,
  "home.music.previous": null,
  "home.open": null,
  "home.search": null,
  "home.shown": null,
});

/** @typedef {{ id: number, method: string, args: unknown[] }} Request */
/** @typedef {{ title: string, body: string }} NotifyInput */

/**
 * A random token for one frame: 32 lowercase hex characters.
 * @returns {string}
 */
export const newToken = () => {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

/**
 * Whether carlos offers this method at all.
 * @param {string} method
 * @returns {boolean}
 */
export const isMethod = (method) => Object.prototype.hasOwnProperty.call(CAPABILITIES, method);

/**
 * The capability a method needs; null when it needs none or is unknown.
 * @param {string} method
 * @returns {string | null}
 */
export const capabilityOf = (method) => (isMethod(method) ? CAPABILITIES[method] : null);

/**
 * The request a message carries, or null when it is not one: a token-prefixed console line whose
 * rest is a JSON request with a numeric id, a non-empty method and an argument array.
 * @param {string} token
 * @param {unknown} message
 * @returns {Request | null}
 */
export const readChannelMessage = (token, message) => {
  if (typeof token !== "string" || token.length === 0) return null;
  if (typeof message !== "string" || !message.startsWith(token)) return null;
  let data;
  try {
    data = JSON.parse(message.slice(token.length));
  } catch {
    return null;
  }
  return readRequest(data);
};

/**
 * @param {unknown} value
 * @returns {Request | null}
 */
export const readRequest = (value) => {
  if (typeof value !== "object" || value === null) return null;
  const record = /** @type {Record<string, unknown>} */ (value);
  const id = record.id;
  if (typeof id !== "number" || !Number.isFinite(id)) return null;
  const method = record.method;
  if (typeof method !== "string" || method.length === 0) return null;
  const args = record.args === undefined ? [] : record.args;
  if (!Array.isArray(args)) return null;
  return { id, method, args };
};

/**
 * Whether the method belongs to the lock screen's API.
 * @param {string} method
 * @returns {boolean}
 */
export const isLockMethod = (method) => method.startsWith("lock.");

/**
 * Whether the method belongs to a home's API.
 * @param {string} method
 * @returns {boolean}
 */
export const isHomeMethod = (method) => method.startsWith("home.");

/**
 * Why the app may not call this method, or null when it may: carlos must offer it, a lockscreen
 * may use only the lock's methods and its info, a home only the home's, every other app none of
 * either, and the app must have been granted the method's capability.
 * @param {{ name: string, granted: string[], kind?: string }} app
 * @param {string} method
 * @returns {string | null}
 */
export const refusal = (app, method) => {
  if (!isMethod(method)) return "carlos does not offer " + method;
  if (app.kind === "lockscreen")
    return method === "app.info" || isLockMethod(method) ? null : app.name + " may only use the lock screen's methods";
  if (app.kind === "home")
    return method === "app.info" || isHomeMethod(method) ? null : app.name + " may only use the home's methods";
  if (isLockMethod(method)) return app.name + " is not a lock screen";
  if (isHomeMethod(method)) return app.name + " is not a home";
  const capability = capabilityOf(method);
  if (capability !== null && !app.granted.includes(capability)) return app.name + " may not use " + capability;
  return null;
};

/**
 * A notify call's one argument, checked: a title of 1 to 120 characters and a body of at most 300.
 * @param {unknown[]} args
 * @returns {{ value: NotifyInput } | { error: string }}
 */
export const readNotify = (args) => {
  if (args.length !== 1) return { error: "notify takes one object" };
  const input = args[0];
  if (typeof input !== "object" || input === null) return { error: "notify takes one object" };
  const record = /** @type {Record<string, unknown>} */ (input);
  if (typeof record.title !== "string") return { error: "notify needs a title" };
  if (record.title.length > MAX_TITLE) return { error: "the title is longer than " + String(MAX_TITLE) + " characters" };
  const title = record.title.trim();
  if (title.length === 0) return { error: "notify needs a title" };
  const body = record.body === undefined ? "" : record.body;
  if (typeof body !== "string") return { error: "notify's body must be text" };
  if (body.length > MAX_BODY) return { error: "the body is longer than " + String(MAX_BODY) + " characters" };
  return { value: { title, body } };
};

/**
 * Why the method's arguments are wrong, or null when they are right. Methods other than notify
 * take none.
 * @param {string} method
 * @param {unknown[]} args
 * @returns {string | null}
 */
export const argumentError = (method, args) => {
  if (method === "notify") {
    const read = readNotify(args);
    return "error" in read ? read.error : null;
  }
  if (method === "home.open")
    return args.length === 1 && typeof args[0] === "string" && /^[a-z0-9-]{1,40}$/.test(args[0]) ? null : "home.open takes an app's id";
  return args.length === 0 ? null : method + " takes no arguments";
};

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

/**
 * Code that dispatches one JSON-string CustomEvent in the frame's isolated world.
 * @param {string} name
 * @param {string} detail
 * @returns {string}
 */
export const wireCode = (name, detail) =>
  "window.dispatchEvent(new CustomEvent(" + JSON.stringify(name) + ",{detail:" + JSON.stringify(detail) + "}))";

/**
 * The answer to a request, as the JSON a `carlos-response` event carries.
 * @param {number} id
 * @param {boolean} ok
 * @param {unknown} value
 * @returns {string}
 */
export const responsePayload = (id, ok, value) => {
  const payload = ok ? { id, ok: true, value } : { id, ok: false, error: String(value) };
  return JSON.stringify(payload);
};

/**
 * An unrequested event for an app, as the JSON a `carlos-event` event carries.
 * @param {string} name
 * @param {unknown} value
 * @returns {string}
 */
export const eventPayload = (name, value) => JSON.stringify({ name, value });

/**
 * The answer to a request, as `executeScript` code.
 * @param {number} id
 * @param {boolean} ok
 * @param {unknown} value
 * @returns {string}
 */
export const responseCode = (id, ok, value) => wireCode(RESPONSE_EVENT, responsePayload(id, ok, value));

/**
 * An unrequested event for an app, as `executeScript` code.
 * @param {string} name
 * @param {unknown} value
 * @returns {string}
 */
export const eventCode = (name, value) => wireCode(EVENT_EVENT, eventPayload(name, value));
