/**
 * @file The parts of the site notifications the backend keeps away from Chromium's DevTools
 * protocol: the page-side shim that replaces Notification on the sites the person pinned, and the
 * validation of what comes back. Pure, so the page's script can be run and inspected in tests.
 */

/** The binding the shim calls with a notification's title, body and tag. */
export const NOTIFY_BINDING = "__carlosNotify";

/** What a site's page asked to notify, after clipping; never logged. */
export interface SiteNotification {
  title: string;
  body: string;
  tag: string;
}

const clip = (value: string, limit: number): string => (value.length > limit ? value.slice(0, limit) : value);

/** Drop anything that is not a notification: an object whose known fields are strings. */
export const parseSiteNotification = (value: unknown): SiteNotification | null => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const title = typeof record["title"] === "string" ? clip(record["title"], 120) : "";
  const body = typeof record["body"] === "string" ? clip(record["body"], 300) : "";
  const tag = typeof record["tag"] === "string" ? clip(record["tag"], 100) : "";
  if (title.length === 0 && body.length === 0) return null;
  return { title, body, tag };
};

/** The binding's payload is a JSON string; anything else, or malformed JSON, is dropped. */
export const parseSiteNotificationJson = (payload: unknown): SiteNotification | null => {
  if (typeof payload !== "string") return null;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(payload) as unknown;
  } catch {
    return null;
  }
  return parseSiteNotification(parsed);
};

/** The origin of a frame's URL, or "" when it has none. */
export const originOf = (url: string): string => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

/** Whether a frame's host is one whose notifications the shell catches. */
export const isNotifyHost = (host: string, hosts: string[]): boolean => hosts.includes(host.toLowerCase());

/**
 * Turn a binding call into the page's event, taking the origin from the frame's own URL: the
 * payload is the site's word, the URL is Chromium's. Null when the frame is not a pinned host or
 * the payload is not a notification.
 */
export const siteNotification = (hosts: string[], frameUrl: string, payload: unknown, at: number): { origin: string; title: string; body: string; tag: string; at: number } | null => {
  const origin = originOf(frameUrl);
  if (origin.length === 0) return null;
  let host = "";
  try {
    host = new URL(frameUrl).hostname;
  } catch {
    return null;
  }
  if (!isNotifyHost(host, hosts)) return null;
  const note = parseSiteNotificationJson(payload);
  if (note === null) return null;
  return { origin, title: note.title, body: note.body, tag: note.tag, at };
};

/**
 * The script installed in a controlled frame at document start. Off the pinned hosts it returns
 * before touching anything; on one it makes the site believe notifications are granted and sends
 * each one to the binding. Shapes stay close to the real objects so a site's own code does not
 * throw on them.
 */
export const notificationShim = (hosts: string[]): string => `(() => {
  const hosts = ${JSON.stringify(hosts)};
  if (!hosts.includes(location.hostname)) return;
  if (window.__carlosNotifyInstalled) return;
  window.__carlosNotifyInstalled = true;
  const send = (data) => {
    try {
      if (typeof window.${NOTIFY_BINDING} === "function") window.${NOTIFY_BINDING}(JSON.stringify(data));
    } catch (error) {
      // The binding is gone (a frame detaching); the notification is simply lost.
    }
  };
  const optionsOf = (value) => (value !== null && typeof value === "object" ? value : {});
  const textOf = (value) => (typeof value === "string" ? value : "");
  class CarlosNotification {
    static get permission() {
      return "granted";
    }
    static get maxActions() {
      return 0;
    }
    static requestPermission(callback) {
      if (typeof callback === "function") callback("granted");
      return Promise.resolve("granted");
    }
    constructor(title, options) {
      const o = optionsOf(options);
      this.title = textOf(title);
      this.body = textOf(o.body);
      this.tag = textOf(o.tag);
      this.icon = textOf(o.icon);
      this.badge = textOf(o.badge);
      this.image = textOf(o.image);
      this.lang = textOf(o.lang);
      this.dir = "auto";
      this.data = o.data;
      this.actions = Array.isArray(o.actions) ? o.actions : [];
      this.timestamp = typeof o.timestamp === "number" ? o.timestamp : Date.now();
      this.silent = o.silent === true;
      this.requireInteraction = o.requireInteraction === true;
      this.onclick = null;
      this.onclose = null;
      this.onerror = null;
      this.onshow = null;
      send({ title: this.title, body: this.body, tag: this.tag });
    }
    close() {
      if (typeof this.onclose === "function") this.onclose({ type: "close", target: this });
    }
    addEventListener() {}
    removeEventListener() {}
    dispatchEvent() {
      return true;
    }
  }
  try {
    window.Notification = CarlosNotification;
  } catch (error) {
    // A page that froze Notification keeps its own.
  }
  const registration = typeof ServiceWorkerRegistration === "undefined" ? null : ServiceWorkerRegistration.prototype;
  if (registration !== null && typeof registration.showNotification === "function") {
    registration.showNotification = function (title, options) {
      const o = optionsOf(options);
      send({ title: textOf(title), body: textOf(o.body), tag: textOf(o.tag) });
      return Promise.resolve();
    };
  }
  const permissions = navigator.permissions;
  if (permissions !== null && typeof permissions === "object" && typeof permissions.query === "function") {
    const original = permissions.query.bind(permissions);
    permissions.query = function (descriptor) {
      if (descriptor !== null && typeof descriptor === "object" && descriptor.name === "notifications") {
        return Promise.resolve({
          state: "granted",
          onchange: null,
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() {
            return true;
          },
        });
      }
      return original(descriptor);
    };
  }
})();`;
