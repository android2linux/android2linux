import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";
import {
  NOTIFY_BINDING,
  isNotifyHost,
  notificationShim,
  originOf,
  parseSiteNotification,
  parseSiteNotificationJson,
  siteNotification,
} from "../src/notify.ts";

const allowed = ["web.whatsapp.com", "x.com"];

const sandboxFor = (hostname: string): { sandbox: Record<string, unknown>; calls: string[] } => {
  const calls: string[] = [];
  class OriginalNotification {}
  class Registration {
    showNotification(): Promise<void> {
      return Promise.resolve();
    }
  }
  const sandbox: Record<string, unknown> = {
    location: { hostname },
    navigator: {
      permissions: {
        query: (descriptor: { name?: string }) => Promise.resolve({ state: descriptor.name === "notifications" ? "prompt" : "granted" }),
      },
    },
    Notification: OriginalNotification,
    ServiceWorkerRegistration: Registration,
    console,
    __carlosNotify: (payload: string) => {
      calls.push(payload);
    },
  };
  sandbox["window"] = sandbox;
  return { sandbox, calls };
};

describe("site notifications", () => {
  it("parses only an object whose known fields are strings", () => {
    assert.deepEqual(parseSiteNotification({ title: "Mãe", body: "Chegou bem?", tag: "t1", icon: "/x" }), {
      title: "Mãe",
      body: "Chegou bem?",
      tag: "t1",
    });
    assert.deepEqual(parseSiteNotification({ title: "Only" }), { title: "Only", body: "", tag: "" });
    assert.equal(parseSiteNotification(null), null);
    assert.equal(parseSiteNotification([{ title: "no" }]), null);
    assert.equal(parseSiteNotification({ title: 3, body: ["no"] }), null);
    assert.equal(parseSiteNotificationJson("{not json"), null);
    assert.equal(parseSiteNotificationJson(12), null);
    assert.deepEqual(parseSiteNotificationJson('{"title":"ok","body":"yes"}'), { title: "ok", body: "yes", tag: "" });
  });

  it("clips the title, body and tag", () => {
    const note = parseSiteNotification({ title: "t".repeat(130), body: "b".repeat(310), tag: "g".repeat(110) });
    assert.ok(note !== null);
    assert.equal(note.title.length, 120);
    assert.equal(note.body.length, 300);
    assert.equal(note.tag.length, 100);
  });

  it("takes the origin from the frame's URL, and ignores a host the page did not name", () => {
    const event = siteNotification(allowed, "https://web.whatsapp.com/send?x=1", '{"title":"Mãe","body":"oi"}', 42);
    assert.deepEqual(event, { origin: "https://web.whatsapp.com", title: "Mãe", body: "oi", tag: "", at: 42 });
    assert.equal(siteNotification(allowed, "https://example.com/", '{"title":"Mãe"}', 42), null);
    assert.equal(siteNotification(allowed, "about:blank", '{"title":"Mãe"}', 42), null);
    assert.equal(siteNotification(allowed, "https://web.whatsapp.com/", "not json", 42), null);
    // The payload cannot change the origin: the frame's URL is what counts.
    const spoofed = siteNotification(allowed, "https://x.com/home", '{"title":"X","origin":"https://evil.example"}', 7);
    assert.equal(spoofed !== null ? spoofed.origin : "", "https://x.com");
    assert.equal(originOf("https://www.instagram.com/p/1"), "https://www.instagram.com");
    assert.equal(originOf("not a url"), "");
    assert.equal(isNotifyHost("X.COM", allowed), true);
  });

  it("runs the shim only on a pinned host", () => {
    const denied = sandboxFor("example.com");
    runInNewContext(notificationShim(allowed), denied.sandbox);
    assert.equal(typeof denied.sandbox["Notification"], "function");
    assert.equal(denied.calls.length, 0, "nothing was sent from a host not in the list");
    assert.equal((denied.sandbox["Notification"] as { name: string }).name, "OriginalNotification");
    assert.equal(denied.sandbox["__carlosNotifyInstalled"], undefined);
  });

  it("makes a pinned host's notifications granted and sends each one", async () => {
    const allowedRun = sandboxFor("web.whatsapp.com");
    runInNewContext(notificationShim(allowed), allowedRun.sandbox);
    const Notification = allowedRun.sandbox["Notification"] as {
      permission: string;
      requestPermission: (callback?: (answer: string) => void) => Promise<string>;
    };
    assert.equal(Notification.permission, "granted");
    let answered = "";
    assert.equal(await Notification.requestPermission((answer) => (answered = answer)), "granted");
    assert.equal(answered, "granted");
    assert.equal(await Notification.requestPermission(), "granted");
    new (allowedRun.sandbox["Notification"] as new (title: string, options: { body: string; tag: string }) => unknown)("Mãe", { body: "Chegou bem?", tag: "chat" });
    const payload = JSON.parse(allowedRun.calls[0] ?? "null") as Record<string, unknown>;
    assert.deepEqual(payload, { title: "Mãe", body: "Chegou bem?", tag: "chat" });
    assert.equal(typeof allowedRun.sandbox[NOTIFY_BINDING], "function");
  });

  it("catches ServiceWorkerRegistration.showNotification and permissions.query", async () => {
    const allowedRun = sandboxFor("x.com");
    runInNewContext(notificationShim(allowed), allowedRun.sandbox);
    const Registration = allowedRun.sandbox["ServiceWorkerRegistration"] as { prototype: { showNotification: (title: string, options: { body: string }) => Promise<void> } };
    await Registration.prototype.showNotification("Bruno", { body: "Hello" });
    const payload = JSON.parse(allowedRun.calls[0] ?? "null") as Record<string, unknown>;
    assert.deepEqual(payload, { title: "Bruno", body: "Hello", tag: "" });
    const permissions = allowedRun.sandbox["navigator"] as { permissions: { query: (descriptor: { name: string }) => Promise<{ state: string }> } };
    assert.equal((await permissions.permissions.query({ name: "notifications" })).state, "granted");
    assert.equal((await permissions.permissions.query({ name: "geolocation" })).state, "granted");
  });
});
