/**
 * @file The live half of the host API: each open Light app's frame has a token from
 * `lib/host-api.js`, a console handler that accepts only that token's requests, and the answers
 * the app was granted. The battery, as the backend shapes it ({ present, level, charging }), is pushed to apps that subscribed through `carlos.on`.
 */
import { Controller } from "@lightstart/light/controller/class";
import { effect } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import {
  argumentError,
  eventCode,
  newToken,
  readChannelMessage,
  readNotify,
  refusal,
  responseCode,
  hostScripts,
} from "../lib/host-api.js";
import { backgroundFile } from "../lib/appearance.js";
import { lockGlance } from "../lib/lock-glance.js";
import { lockLines } from "../lib/lock-lines.js";
import appearance from "./appearance.js";
import apps from "./apps.js";
import device from "./device.js";
import hub from "./hub.js";
import lock from "./lock.js";
import lockLook from "./lock-look.js";
import music from "./music.js";
import notifications from "./notifications.js";
import person from "./person.js";
import power from "./power.js";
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
 * }} HostSession
 */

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
          for (const session of listening) this._run(session, eventCode("system.battery", value));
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
        if (session.lines) this._run(session, eventCode("lock.lines", value));

    });
    this.$own(() => lineChanges.dispose());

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
        if (session.glance) this._run(session, eventCode("lock.glance", value));

    });
    this.$own(() => glanceChanges.dispose());

    let themeReady = false;
    let themeJson = "";
    const themeChanges = effect(() => {
      const value = lockLook.theme.value;
      const json = JSON.stringify(value);
      if (!themeReady) {
        themeReady = true;
        themeJson = json;
        return;
      }
      if (json === themeJson) return;
      themeJson = json;
      for (const session of this._lockSessions()) this._run(session, eventCode("lock.theme", value));
    });
    this.$own(() => themeChanges.dispose());

    const pinChanges = effect(() => {
      const event = lock.pinEvent.value;
      if (event === null) return;
      for (const session of this._lockSessions()) this._run(session, eventCode("lock.pin", event));
    });
    this.$own(() => pinChanges.dispose());

    let screenLast = power.screenOn.value;
    const wakeChanges = effect(() => {
      const on = power.screenOn.value;
      if (on && !screenLast) for (const session of this._lockSessions()) this._run(session, eventCode("lock.wake", null));
      screenLast = on;
    });
    this.$own(() => wakeChanges.dispose());
    return null;
  }

  /**
   * Starts a frame's channel: a new token, its content script, and the session that answers it.
   * @param {Installed} record
   * @param {FrameElement} frame
   * @param {string} origin
   * @returns {{ token: string, scripts: unknown[] }}
   */
  open(record, frame, origin) {
    const token = newToken();
    this._sessions.set(record.id, { record, frame, token, battery: false, lines: false, glance: false });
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

  _glanceValue() {
    return lockGlance({
      person: { name: person.name.value, picture: person.picture.value },
      tasks: tasks.state.value,
      weather: weather.current.value,
      hub: hub.summary.value,
      installed: apps.installed.value,
      wallpaper: "/.carlos/wallpapers/" + backgroundFile(appearance.background.value),
      privacy: lockLook.privacy.value,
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
      value = { theme: lockLook.theme.value, privacy: lockLook.privacy.value, pinRequired, now: Date.now() };
    } else if (request.method === "lock.lines") {
      session.lines = true;
      value = this._linesValue();
    } else if (request.method === "lock.glance") {
      session.glance = true;
      value = this._glanceValue();
    } else if (request.method === "lock.unlock") value = await lock.go();
    else if (request.method === "lock.opened") {
      lock.opened();
      value = null;
    } else if (request.method === "lock.shown") {
      lock.shown();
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
    this._run(session, responseCode(id, ok, value));
  }

  /**
   * Runs code in the frame's isolated world; a failure is dropped like a closed window's.
   * @param {HostSession} session
   * @param {string} code
   */
  _run(session, code) {
    const frame = session.frame;
    if (typeof frame.executeScript !== "function") return;
    try {
      Promise.resolve(frame.executeScript({ code })).catch(() => {});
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
