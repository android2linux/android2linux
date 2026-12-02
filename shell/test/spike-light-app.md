# Spike: a Light app in a controlled frame

Run with `node --test test/spike-light-app.test.ts` in `shell/`. It starts the shell as the
dev-mode IWA in headless Chromium 158 (the same harness as `app.test.ts`), adds a loopback server
that answers `*.apps.localhost`, and logs every value below as a `SPIKE` line.

## 1. Origin

Chromium resolves `*.localhost` without DNS: the server, bound to `127.0.0.1`, received
`Host: demo.apps.localhost:37797` and `Host: other.apps.localhost:37797`. The page inside reports
`location.origin` `http://demo.apps.localhost:37797`, `window.isSecureContext` `true`, and
`window.top === window` `true`; it is a secure, top-level context.

Storage separates by origin and by partition. The demo frame wrote `spike-key` = `demo-value` and
cookie `spike=demo-value`. The other origin read `{"ls":null,"cookie":""}`. Removing the demo
frame and opening the same origin again on `persist:app-demo` read `demo-value` back (the
partition persists); opening it on a fresh `persist:app-fresh` read `{"ls":null,"cookie":""}`.
One limit: Chromium refused a second *concurrent* controlled frame on an origin another frame
already held (only `loadstart`, no request reached the server). Different origins coexist fine.

## 2. Channel, app to shell

A `document-start`, origin-scoped content script in the isolated world held a random token and
logged `token + JSON`. The embedder's `consolemessage` handler received it. An object detail
crossed intact: `{"type":"object","isString":false,"id":1,"method":"echo","args":["hello"]}`; a
JSON-string detail crossed too. The app's own page script spoofed `__carlos_frame_ready__`,
`not-the-token` and a JSON payload: all three reached `consolemessage` (10 messages total) but
none was accepted; only the six token-prefixed messages were.

`executeScript` runs in the *isolated* world, not the page: its code saw
`typeof globalThis.__carlosToken === "string"` and `typeof window.__appInfo === "undefined"`.
The embedder therefore cannot call the app's globals; it can only exchange DOM events.

## 3. Channel, shell to app

The embedder answers by calling `executeScript({ code })`, whose code (in the isolated world)
dispatches `carlos-wire-response`; the content script relays it as a `carlos-response`
CustomEvent whose detail is a JSON string, and the app's main world receives and parses it. For
100 sequential app → shell → app requests: 100 samples, 0 errors, median **0.9 ms**, worst
**2.3 ms**, min 0.5 ms. An earlier run measured median 0.7 ms, worst 6.2 ms.

## 4. Events, shell to app

The same route carries unrequested events: `carlos-wire-event` is relayed as `carlos-event`.
Three `{"name":"system.battery","value":1..3}` sent one second apart all arrived in order.

## 5. What breaks

The IWA enforces Trusted Types even without a CSP meta tag (`cspMeta` null, `window.trustedTypes`
an object, no default policy). `eval("1+1")` returns `2`, but `innerHTML` fails with “This
document requires 'TrustedHTML' assignment” and `script.textContent` with “This document requires
'TrustedScript' assignment”; `securitypolicyviolation` reports `require-trusted-types-for`.
Shell code that builds DOM or scripts must use Light's Trusted Types policy; strings handed to
`executeScript` are code, not DOM sinks, and are fine. `HTMLControlledFrameElement` exists and
frames load under the existing dev-mode install and `--headless=new --no-proxy-server`; the
manifest's `permissions_policy: { "controlled-frame": ["self"] }` is what permits them. No extra
permission or flag was needed.

## What section 3 should change, and the recommended channel

Section 3 assumes a `Port` over `contentWindow.postMessage` or a relay “as the shortcuts do”.
The spike shows the transport: app → shell is a token-prefixed `console.log` from a document-start
isolated-world content script, accepting `carlos-request` CustomEvents; shell → app is
`executeScript` into that same isolated world, which re-dispatches `carlos-response` and
`carlos-event` DOM events the page sees. Keep `@lightstart/rpc`, but its ControlledFrame `Port`
is this relay, and the direction down is DOM events, not `executeScript` calling page code.
Details should be JSON strings (objects work today, strings are version-safe). The section should
also state that the shell enforces Trusted Types, and that one app should not have two concurrent
frames on one origin.
