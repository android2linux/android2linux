/**
 * @file The page pieces of the host API (ARCHITECTURE.md, "The host API"): the client the app's
 * main world gets as `window.carlos`, the content script that relays its `@lightstart/rpc` frames
 * as token-prefixed console lines, and the scripts that inject them. The channel's tables, parsing
 * and answers stay in lib/host-api.js.
 */

/**
 * The client's code: the main world's `window.carlos`. It sends rpc request frames and settles each
 * promise by id when a response arrives; `on` keeps listeners for a mirrored signal (saying hello)
 * and for relayed events. `window.carlos.port` carries the same frames for a client running
 * `@lightstart/rpc` itself.
 */
export const CLIENT_CODE = `(() => {
  const pending = new Map();
  const listeners = new Map();
  const ports = new Set();
  let seq = 0;
  let info = null;
  const deliver = (name, value) => {
    const set = listeners.get(name);
    if (set === undefined) return;
    for (const fn of [...set]) {
      try { fn(value); } catch (error) {}
    }
  };
  const emit = (frame) => {
    window.dispatchEvent(new CustomEvent("carlos-request", { detail: JSON.stringify(frame) }));
  };
  const receive = (frame) => {
    for (const fn of [...ports]) {
      try { fn({ data: frame }); } catch (error) {}
    }
    if (frame.kind === "response") {
      const id = String(frame.id);
      const entry = pending.get(id);
      if (entry === undefined) return;
      pending.delete(id);
      if (frame.ok === true) entry.resolve(frame.value);
      else entry.reject(new Error(frame.error !== null && typeof frame.error === "object" && typeof frame.error.message === "string" ? frame.error.message : "the request failed"));
      return;
    }
    if (frame.kind === "mirror" && typeof frame.signal === "string") {
      deliver(frame.signal, frame.value);
      return;
    }
    if (frame.kind === "event" && typeof frame.event === "string") deliver(frame.event, frame.value);
  };
  const send = (method, args) => new Promise((resolve, reject) => {
    const id = String(++seq);
    pending.set(id, { resolve: resolve, reject: reject });
    emit({ kind: "request", id: id, name: method, payload: args === undefined ? [] : args });
  });
  const hello = (name) => {
    emit({ kind: "hello", signal: name });
  };
  const frameOf = (event) => {
    let data;
    try { data = JSON.parse(event.detail); } catch (error) { return null; }
    return data !== null && typeof data === "object" ? data : null;
  };
  window.addEventListener("carlos-message", (event) => {
    const frame = frameOf(event);
    if (frame !== null) receive(frame);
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
      const existed = listeners.has(name);
      const set = existed ? listeners.get(name) : new Set();
      listeners.set(name, set);
      set.add(fn);
      if (!existed) hello(name);
      return () => {
        set.delete(fn);
        if (set.size === 0) listeners.delete(name);
      };
    },
    port: {
      postMessage: (frame) => emit(frame),
      addEventListener: (type, fn) => { if (type === "message") ports.add(fn); },
      removeEventListener: (type, fn) => { if (type === "message") ports.delete(fn); },
    },
  };
})();`;

/**
 * The content script for a frame: it holds the token, injects the client into the main world (the
 * app's origin is plain http, so a script element's text is allowed), and relays each frame as a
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
