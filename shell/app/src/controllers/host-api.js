/**
 * @file The live half of the host API: each open Light app's frame has a token from
 * `lib/host-api.js`, a console handler that accepts only that token's requests, and the answers
 * the app was granted. The battery, as the backend shapes it ({ present, level, charging }), is pushed to apps that subscribed through `carlos.on`.
 */
import { Controller } from "@lightstart/light/controller/class";
import { effect } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import {
  EVENT_EVENT,
  RESPONSE_EVENT,
  argumentError,
  eventPayload,
  newToken,
  readChannelMessage,
  readNotify,
  readRequest,
  refusal,
  responsePayload,
  hostScripts,
  wireCode,
} from "../lib/host-api.js";
import { backgroundFile } from "../lib/appearance.js";
import { appById } from "../lib/apps.js";
import { hasControlledFrame } from "../lib/frame.js";
import { homeApps, homeLive } from "../lib/home-apps.js";
import { lockGlance } from "../lib/lock-glance.js";
import { lockLines } from "../lib/lock-lines.js";
import { lockMusic, musicChanged } from "../lib/lock-music.js";
import appearance from "./appearance.js";
import apps from "./apps.js";
import boot, { CAP_MS } from "./boot.js";
import device from "./device.js";
import homeLook from "./home-look.js";
import hub from "./hub.js";
import lock from "./lock.js";
import lockLook from "./lock-look.js";
import look from "./look.js";
import music from "./music.js";
import notifications from "./notifications.js";
import person from "./person.js";
import power from "./power.js";
import start from "./start.js";
import tasks from "./tasks.js";
import weather from "./weather.js";

/** @import { Installed } from "../../../contract.ts" */
/** @import { FrameElement } from "../lib/frame.js" */
/** @import { Request } from "../lib/host-api.js" */

/**
 * @typedef {{
 *   record: Installed,
 *   frame: FrameElement,
 *   token: string,
 *   battery: boolean,
 *   lines: boolean,
 *   glance: boolean,
 *   music: boolean,
 *   apps: boolean,
 *   send: (name: string, detail: string) => void,
 * }} HostSession
 */

/**
 * The heights a home keeps clear at the top and the bottom: the status bar's and the navigation
 * bar's, which float over it.
 * @returns {{ top: number, bottom: number }}
 */
const insets = () => {
  if (typeof document === "undefined") return { top: 44, bottom: 76 };
  const style = getComputedStyle(document.documentElement);
  const read = (/** @type {string} */ name, /** @type {number} */ fallback) => {
    const value = parseFloat(style.getPropertyValue(name));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  return { top: read("--status", 44), bottom: read("--navbar-clear", 76) };
};

class HostApi extends Controller {
  /** @type {Map<string, HostSession>} */
  _sessions = new Map();

  constructor() {
    super("host-api");
  }

  connected() {
    const follow = effect(() => {
      if (device.battery.value === null) return;
      const listening = [...this._sessions.values()].filter((session) => session.battery);
      if (listening.length === 0) return;
      void backend().call.battery().then(
        (value) => {
          for (const session of listening) this._run(session, EVENT_EVENT, eventPayload("system.battery", value));
        },
        () => undefined,
      );
    });
    this.$own(() => follow.dispose());

    let linesReady = false;
    let linesJson = "";
    const lineChanges = effect(() => {
      const value = this._linesValue();
      const json = JSON.stringify(value);
      if (!linesReady) {
        linesReady = true;
        return;
      }
      if (json === linesJson) return;
      linesJson = json;
      for (const session of this._lockSessions())
        if (session.lines) this._run(session, EVENT_EVENT, eventPayload("lock.lines", value));

    });
    this.$own(() => lineChanges.dispose());

    /** @type {import("../lib/lock-music.js").LockMusic | null} */
    let musicSent = null;
    let musicReady = false;
    const musicChanges = effect(() => {
      const value = this._musicValue();
      if (!musicReady) {
        musicReady = true;
        musicSent = value;
        return;
      }
      if (!musicChanged(musicSent, value)) return;
      musicSent = value;
      for (const session of this._lockSessions())
        if (session.music) this._run(session, EVENT_EVENT, eventPayload("lock.music", value));
    });
    this.$own(() => musicChanges.dispose());

    let glanceReady = false;
    let glanceJson = "";
    const glanceChanges = effect(() => {
      const value = this._glanceValue();
      const json = JSON.stringify(value);
      if (!glanceReady) {
        glanceReady = true;
        return;
      }
      if (json === glanceJson) return;
      glanceJson = json;
      for (const session of this._lockSessions())
        if (session.glance) this._run(session, EVENT_EVENT, eventPayload("lock.glance", value));

    });
    this.$own(() => glanceChanges.dispose());

    let themeReady = false;
    let themeJson = "";
    const themeChanges = effect(() => {
      const value = look.packageTheme.value;
      const json = JSON.stringify(value);
      if (!themeReady) {
        themeReady = true;
        themeJson = json;
        return;
      }
      if (json === themeJson) return;
      themeJson = json;
      for (const session of this._lockSessions()) this._run(session, EVENT_EVENT, eventPayload("lock.theme", value));
    });
    this.$own(() => themeChanges.dispose());

    /**
     * Pushes a home's value to every home that asked for it, when it changes.
     * @param {string} name
     * @param {() => unknown} read
     * @param {(session: HostSession) => boolean} asked
     */
    const homeEvent = (name, read, asked) => {
      let ready = false;
      let json = "";
      const changes = effect(() => {
        const value = read();
        const next = JSON.stringify(value);
        if (!ready) {
          ready = true;
          json = next;
          return;
        }
        if (next === json) return;
        json = next;
        for (const session of this._homeSessions()) if (asked(session)) this._run(session, EVENT_EVENT, eventPayload(name, value));
      });
      this.$own(() => changes.dispose());
    };
    homeEvent("home.lines", () => this._homeLinesValue(), (session) => session.lines);
    homeEvent("home.apps", () => this._homeAppsValue(), (session) => session.apps);
    homeEvent("home.info", () => ({ ...this._homeInfoValue(), now: 0 }), () => true);

    /** @type {import("../lib/lock-music.js").LockMusic | null} */
    let homeMusicSent = null;
    let homeMusicReady = false;
    const homeMusicChanges = effect(() => {
      const value = this._homeMusicValue();
      if (!homeMusicReady) {
        homeMusicReady = true;
        homeMusicSent = value;
        return;
      }
      if (!musicChanged(homeMusicSent, value)) return;
      homeMusicSent = value;
      for (const session of this._homeSessions()) if (session.music) this._run(session, EVENT_EVENT, eventPayload("home.music", value));
    });
    this.$own(() => homeMusicChanges.dispose());

    const pinChanges = effect(() => {
      const event = lock.pinEvent.value;
      if (event === null) return;
      for (const session of this._lockSessions()) this._run(session, EVENT_EVENT, eventPayload("lock.pin", event));
    });
    this.$own(() => pinChanges.dispose());

    let screenLast = power.screenOn.value;
    const wakeChanges = effect(() => {
      const on = power.screenOn.value;
      if (on && !screenLast) for (const session of this._lockSessions()) this._run(session, EVENT_EVENT, eventPayload("lock.wake", null));
      screenLast = on;
    });
    this.$own(() => wakeChanges.dispose());
    return null;
  }

  /**
   * Starts a frame's channel: a new token, its content script, and the session that answers it.
   * A controlled frame answers through `executeScript`; a browser tab's iframe gives its own send,
   * which dispatches the event in the page directly.
   * @param {Installed} record
   * @param {FrameElement} frame
   * @param {string} origin
   * @param {(name: string, detail: string) => void} [send]
   * @returns {{ token: string, scripts: unknown[] }}
   */
  open(record, frame, origin, send) {
    const token = newToken();
    const deliver = send ?? ((name, detail) => {
      if (typeof frame.executeScript !== "function") return;
      try {
        Promise.resolve(frame.executeScript({ code: wireCode(name, detail) })).catch(() => {});
      } catch {}
    });
    this._sessions.set(record.id, { record, frame, token, battery: false, lines: false, glance: false, music: false, apps: false, send: deliver });
    return { token, scripts: hostScripts(origin, token) };
  }

  /** Drops a frame's token and its subscription when its window closes or the app goes. @param {string} id */
  forget(id) {
    this._sessions.delete(id);
  }

  /** @returns {HostSession[]} */
  _lockSessions() {
    return [...this._sessions.values()].filter((session) => session.record.kind === "lockscreen");
  }

  /** @returns {HostSession[]} */
  _homeSessions() {
    return [...this._sessions.values()].filter((session) => session.record.kind === "home");
  }

  /** A home sees everything a lock may show, unfiltered: it is behind the lock. */
  _homeLinesValue() {
    return lockLines({
      messages: { count: hub.summary.value.total, senders: hub.summary.value.senders },
      tasks: tasks.state.value,
      weather: weather.current.value,
      playing: music.nowPlaying.value,
      battery: device.battery.value,
      privacy: { messages: "names", task: "title", weather: true, music: true },
    });
  }

  _homeMusicValue() {
    return lockMusic({
      hasTrack: music.hasTrack.value,
      title: music.title.value,
      artist: music.artist.value,
      playing: music.playing.value,
      position: music.position.value,
      duration: music.duration.value,
    }, true, Date.now());
  }

  _homeAppsValue() {
    const state = tasks.state.value;
    const entries = [
      ...apps.shell.value.map((record) => ({ id: record.id, record, start: false })),
      ...apps.installed.value.filter((record) => record.kind !== "lockscreen" && record.kind !== "home").map((record) => ({ id: record.id, record, start: record.start })),
    ];
    return homeApps({
      entries,
      live: homeLive({ hub: hub.summary.value.apps, missed: start.missedCalls.value, tasksLeft: Math.max(0, state.total - state.done) }),
      icons: hasControlledFrame() ? "/.carlos/icons/" : "/icons/",
      ground: look.theme.value.roles.ground,
    });
  }

  _homeInfoValue() {
    return { theme: look.packageTheme.value, options: homeLook.options.value, insets: insets(), person: { name: person.name.value }, now: Date.now() };
  }

  _linesValue() {
    return lockLines({
      messages: { count: hub.summary.value.total, senders: hub.summary.value.senders },
      tasks: tasks.state.value,
      weather: weather.current.value,
      playing: music.nowPlaying.value,
      battery: device.battery.value,
      privacy: lockLook.privacy.value,
    });
  }

  _musicValue() {
    return lockMusic({
      hasTrack: music.hasTrack.value,
      title: music.title.value,
      artist: music.artist.value,
      playing: music.playing.value,
      position: music.position.value,
      duration: music.duration.value,
    }, lockLook.privacy.value.music, Date.now());
  }

  _glanceValue() {
    return lockGlance({
      person: { name: person.name.value, picture: person.picture.value },
      tasks: tasks.state.value,
      weather: weather.current.value,
      hub: hub.summary.value,
      installed: apps.installed.value,
      wallpaper: "/.carlos/wallpapers/" + backgroundFile(appearance.background.value),
      privacy: lockLook.privacy.value,
      icons: hasControlledFrame() ? "/.carlos/icons/" : "/icons/",
    });
  }

  /**
   * Reads one console line; anything but this frame's token-prefixed request is ignored.
   * @param {string} id
   * @param {string} message
   */
  accept(id, message) {
    const session = this._sessions.get(id);
    if (session === undefined) return;
    const request = readChannelMessage(session.token, message);
    if (request === null) return;
    void this._handle(session, request).catch((error) => this._reply(session, request.id, false, "carlOS could not answer: " + String(error)));
  }

  /**
   * Reads one request a browser tab's iframe dispatched in its own page, with no token.
   * @param {string} id
   * @param {unknown} value
   */
  receive(id, value) {
    const session = this._sessions.get(id);
    if (session === undefined) return;
    const request = readRequest(value);
    if (request === null) return;
    void this._handle(session, request).catch((error) => this._reply(session, request.id, false, "carlOS could not answer: " + String(error)));
  }

  /**
   * @param {HostSession} session
   * @param {Request} request
   * @returns {Promise<void>}
   */
  async _handle(session, request) {
    const reason = refusal(session.record, request.method);
    if (reason !== null) {
      this._log(session, request.method, reason);
      this._reply(session, request.id, false, reason);
      return;
    }
    const bad = argumentError(request.method, request.args);
    if (bad !== null) {
      this._log(session, request.method, bad);
      this._reply(session, request.id, false, bad);
      return;
    }
    if (request.method === "notify") {
      const read = readNotify(request.args);
      if ("error" in read) {
        this._log(session, request.method, read.error);
        this._reply(session, request.id, false, read.error);
        return;
      }
      notifications.notify({
        app: session.record.id,
        appName: session.record.name,
        title: read.value.title,
        text: read.value.body,
        record: session.record,
      });
      this._log(session, request.method, "");
      this._reply(session, request.id, true, null);
      return;
    }
    /** @type {unknown} */
    let value = null;
    if (request.method === "app.info")
      value = {
        id: session.record.id,
        name: session.record.name,
        version: session.record.version,
        capabilities: [...session.record.granted],
      };
    else if (request.method === "lock.info") {
      /** @type {boolean} */
      let pinRequired = true;
      try {
        pinRequired = (await backend().call.pinRequired()) !== false;
      } catch {}
      value = { theme: look.packageTheme.value, privacy: lockLook.privacy.value, pinRequired, now: Date.now() };
    } else if (request.method === "lock.lines") {
      session.lines = true;
      value = this._linesValue();
    } else if (request.method === "lock.music") {
      session.music = true;
      value = this._musicValue();
    } else if (request.method === "lock.music.toggle" || request.method === "lock.music.next" || request.method === "lock.music.previous") {
      if (this._musicValue() !== null)
        if (request.method === "lock.music.toggle") await music.toggle();
        else if (request.method === "lock.music.next") music.next();
        else music.previous();

      value = this._musicValue();
    } else if (request.method === "lock.glance") {
      session.glance = true;
      value = this._glanceValue();
    } else if (request.method === "lock.unlock") value = await lock.go();
    else if (request.method === "lock.opened") {
      lock.opened();
      value = null;
    } else if (request.method === "lock.shown") {
      // Answered once the boot layer is gone, so a look starts moving only when it can be seen.
      lock.shown();
      await Promise.race([boot.whenDone(), new Promise((resolve) => setTimeout(resolve, CAP_MS))]);
      value = null;
    } else if (request.method === "home.info") value = this._homeInfoValue();
    else if (request.method === "home.lines") {
      session.lines = true;
      value = this._homeLinesValue();
    } else if (request.method === "home.apps") {
      session.apps = true;
      value = this._homeAppsValue();
    } else if (request.method === "home.music") {
      session.music = true;
      value = this._homeMusicValue();
    } else if (request.method === "home.music.toggle" || request.method === "home.music.next" || request.method === "home.music.previous") {
      if (this._homeMusicValue() !== null)
        if (request.method === "home.music.toggle") await music.toggle();
        else if (request.method === "home.music.next") music.next();
        else music.previous();
      value = this._homeMusicValue();
    } else if (request.method === "home.open") {
      const id = /** @type {string} */ (request.args[0]);
      if (appById(id) !== null) start.launch(id);
      else if (apps.installed.value.some((record) => record.id === id && record.kind !== "lockscreen" && record.kind !== "home")) void apps.open(id);
      else {
        this._log(session, request.method, "no app " + id);
        this._reply(session, request.id, false, "carlOS has no app " + id);
        return;
      }
      value = null;
    } else if (request.method === "home.search") {
      await start.search();
      value = null;
    } else if (request.method === "home.shown") {
      homeLook.drawn(session.record.id);
      value = null;
    } else if (request.method === "system.battery") {
      session.battery = true;
      value = await backend().call.battery();
    } else if (request.method === "system.network")
      value = { online: device.online.value, wifi: device.wifi.value, cell: device.cell.value };
    this._log(session, request.method, "");
    this._reply(session, request.id, true, value);
  }

  /**
   * @param {HostSession} session
   * @param {number} id
   * @param {boolean} ok
   * @param {unknown} value
   */
  _reply(session, id, ok, value) {
    this._run(session, RESPONSE_EVENT, responsePayload(id, ok, value));
  }

  /**
   * Sends one event to the frame; a failure is dropped like a closed window's.
   * @param {HostSession} session
   * @param {string} name
   * @param {string} detail
   */
  _run(session, name, detail) {
    try {
      session.send(name, detail);
    } catch {}
  }

  /**
   * One line per request or refusal: the method and the app, never the arguments.
   * @param {HostSession} session
   * @param {string} method
   * @param {string} reason
   */
  _log(session, method, reason) {
    const text = "host " + session.record.id + ": " + method + (reason.length > 0 ? " (" + reason + ")" : "");
    void Promise.resolve(backend().log("info", text)).catch(() => {});
  }
}

export default new HostApi();
