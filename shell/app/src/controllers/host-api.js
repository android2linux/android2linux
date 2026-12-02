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
import device from "./device.js";
import notifications from "./notifications.js";

/** @import { Installed } from "../../../contract.ts" */
/** @import { FrameElement } from "../lib/frame.js" */
/** @import { Request } from "../lib/host-api.js" */

/**
 * @typedef {{
 *   record: Installed,
 *   frame: FrameElement,
 *   token: string,
 *   battery: boolean,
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
    this._sessions.set(record.id, { record, frame, token, battery: false });
    return { token, scripts: hostScripts(origin, token) };
  }

  /** Drops a frame's token and its subscription when its window closes or the app goes. @param {string} id */
  forget(id) {
    this._sessions.delete(id);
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
    else if (request.method === "system.battery") {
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
