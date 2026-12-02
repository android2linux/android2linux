import View from "@lightstart/light";
import backdrop from "../controllers/backdrop.js";
import { html, nothing } from "@lightstart/light/html";
import apps from "../controllers/apps.js";
import clock from "../controllers/clock.js";
import hub from "../controllers/hub.js";
import lock from "../controllers/lock.js";
import person from "../controllers/person.js";
import tasks from "../controllers/tasks.js";
import weather from "../controllers/weather.js";
import { HUB_MESSAGES, hubApp } from "../lib/catalog.js";
import { lockDate, lockProjects, lockToday } from "../lib/lock.js";
import { markOf } from "../lib/mark.js";
import { animate, releaseDecision, stagger } from "../lib/motion.js";
import { clockText } from "../lib/time.js";

/** @import { Installed } from "../../../contract.ts" */

const SWIPE = 0.4;
const PEEK = 24;
const TAP = 10;
const TURN = 180;
const TURN_STEP = 40;

/**
 * @param {string} digit
 * @param {boolean} disabled
 */
const pinKey = (digit, disabled) => html`
  <button type="button" class="lock-pin-key" data-digit=${digit} ?disabled=${disabled}
    @pointerdown=${(/** @type {PointerEvent} */ event) => { event.preventDefault(); lock.pressDigit(digit); }}
    @click=${(/** @type {MouseEvent} */ event) => { if (event.detail === 0) lock.pressDigit(digit); }}>${digit}</button>`;

/**
 * @param {{ id: string, count: number }} app
 */
const hubSquare = (app) => {
  const entry = hubApp(app.id, apps.installed.value);
  if (entry === null) return nothing;
  if (entry === HUB_MESSAGES)
    return html`<span class="lock-appct"><span class="sq" style=${"background:" + HUB_MESSAGES.color}><lc-icon name="os-app-messages"></lc-icon></span><span class="ct">${app.count}</span></span>`;
  const mark = markOf(/** @type {Installed} */ (entry));
  const text = mark.image.length === 0 && mark.glyph.length === 0;
  const style = "background:" + mark.color + (text ? ";font:600 14px 'Noto Sans', sans-serif" : "");
  return html`<span class="lock-appct"><span class="sq" style=${style}><carlos-app-mark .app=${/** @type {Installed} */ (entry)}></carlos-app-mark></span><span class="ct">${app.count}</span></span>`;
};

class LockView extends View {
  /** @type {{ id: number, from: number, last: number, at: number, speed: number } | null} */
  _drag = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  _quiet = null;
  _turning = false;
  _pinLast = false;
  _lockedLast = false;

  connected() {
    this.id = "lock";
    this.classList.add("lockscreen");
    this.$own(backdrop.watch(this));
    this.hidden = !lock.locked.value;
    this.addEventListener("pointerdown", (/** @type {PointerEvent} */ event) => this._down(event));
    this.addEventListener("pointermove", (/** @type {PointerEvent} */ event) => this._move(event));
    this.addEventListener("pointerup", (/** @type {PointerEvent} */ event) => this._release(event));
    this.addEventListener("pointercancel", (/** @type {PointerEvent} */ event) => this._release(event));
    this.$own(() => {
      if (this._quiet !== null) clearTimeout(this._quiet);
    });
  }

  updated() {
    const locked = lock.locked.value;
    const pin = lock.pinShown.value;
    this.hidden = !locked;
    if (locked && !this._lockedLast) this._setLift(0, false);
    if (pin !== this._pinLast) {
      this._setLift(0, false);
      if (pin) this._playPin();
    }
    this._lockedLast = locked;
    this._pinLast = pin;
  }

  /** @param {PointerEvent} event */
  _down(event) {
    if (this.hidden || this._turning || lock.pinShown.value || this._drag !== null) return;
    this._drag = { id: event.pointerId, from: event.clientY, last: event.clientY, at: event.timeStamp, speed: 0 };
    if (typeof this.setPointerCapture === "function") this.setPointerCapture(event.pointerId);
    if (this._quiet !== null) clearTimeout(this._quiet);
    this._quiet = null;
    this.querySelector(".lock-hint")?.classList.add("touched");
    this._setLift(PEEK, true);
  }

  /** @param {PointerEvent} event */
  _move(event) {
    const drag = this._drag;
    if (drag === null || event.pointerId !== drag.id) return;
    const dt = event.timeStamp - drag.at;
    if (dt > 0) drag.speed = 0.6 * ((drag.last - event.clientY) / dt) + 0.4 * drag.speed;
    drag.last = event.clientY;
    drag.at = event.timeStamp;
    const up = Math.max(0, drag.from - event.clientY);
    if (up >= TAP) this._setLift(PEEK + up, false);
  }

  /** @param {PointerEvent} event */
  _release(event) {
    const drag = this._drag;
    if (drag === null || event.pointerId !== drag.id) return;
    const up = Math.max(0, drag.from - drag.last);
    const speed = drag.speed;
    this._drag = null;
    const height = this.clientHeight || innerHeight;
    const whole = height * SWIPE;
    const through = event.type === "pointerup" && up >= TAP && releaseDecision(up / whole, (speed * 1000) / whole);
    if (!through) {
      this._setLift(0, true);
      this._quiet = setTimeout(() => {
        this._quiet = null;
        this.querySelector(".lock-hint")?.classList.remove("touched");
      }, 1500);
      return;
    }
    this.querySelector(".lock-hint")?.classList.remove("touched");
    this._setLift(height, true);
    void this._goOn();
  }

  async _goOn() {
    const answer = await lock.proceed();
    if (answer === "unlock") await this._leave();
    else lock.askPin();
  }

  async _leave() {
    if (this._turning) return;
    this._turning = true;
    const tiles = [...this.querySelectorAll(".lock-grid > .lock-tile")].filter((tile) => tile instanceof HTMLElement && !tile.hidden);
    await Promise.all(
      /** @type {HTMLElement[]} */ (tiles).map((tile, index) =>
        animate(tile, [{ transform: "rotateY(0deg)", opacity: 1 }, { transform: "rotateY(-90deg)", opacity: 0.2 }], {
          duration: TURN,
          easing: "ease-in",
          delay: index * TURN_STEP,
          fill: "both",
        }).finished.catch(() => null),
      ),
    );
    this._turning = false;
    lock.unlock();
  }

  _playPin() {
    const pin = this.querySelector(".lock-pin");
    const pad = this.querySelector(".lock-pin-pad");
    if (pin instanceof HTMLElement)
      animate(pin, [{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: "enter", easing: "ease", fill: "backwards" });
    if (pad instanceof HTMLElement)
      stagger([...pad.children], [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: "enter", easing: "ease", delay: 60, fill: "backwards" });
  }

  /**
   * @param {number} px
   * @param {boolean} settle
   */
  _setLift(px, settle) {
    const height = this.clientHeight || innerHeight;
    for (const part of [this.querySelector(".lock-face"), this.querySelector(".lock-hint")]) {
      if (!(part instanceof HTMLElement)) continue;
      part.style.transition = settle ? "" : "none";
      part.style.transform = px > 0 ? "translateY(" + String(-px) + "px)" : "";
      part.style.opacity = px > 0 ? String(Math.max(0, 1 - px / height)) : "";
    }
  }

  render() {
    if (!lock.locked.value) return nothing;
    const now = clock.now.value;
    const current = weather.current.value;
    const name = person.name.value;
    const picture = person.picture.value;
    const today = lockToday(tasks.state.value);
    const projects = lockProjects(tasks.state.value);
    const summary = hub.summary.value;
    const pinShown = lock.pinShown.value;
    const digits = lock.pinDigits.value;
    const disabled = lock.pinBusy.value || lock.pinWaiting.value;
    return html`
      <div class="lock-face" ?hidden=${pinShown}>
        <div class="lock-grid">
          <div class="lock-tile lock-me" data-role="content">
            <div class="lock-photo" ?hidden=${picture === null} style=${picture === null ? "" : 'background-image:url("' + picture + '")'}></div>
            <div class="lock-shade" ?hidden=${picture === null}></div>
            <span class="lock-initial" ?hidden=${picture !== null || name.length === 0}>${name.length > 0 ? name.charAt(0).toUpperCase() : ""}</span>
            <span class="lock-name">${name}</span>
          </div>
          <div class="lock-tile lock-glass lock-clock" data-role="live">
            <span class="lock-mark"><lc-icon name="os-lock"></lc-icon></span>
            <div class="lock-clock-time">${clockText(now)}</div>
            <div class="lock-clock-date">${lockDate(now)}</div>
            <div class="lock-clock-weather" ?hidden=${current === null}>
              <span class="lock-weather-icon"><lc-icon name=${"os-" + (current?.icon ?? "cloud")}></lc-icon></span>
              <span class="lock-weather-temp">${current === null ? "" : String(current.temp) + "\u00b0"}</span>
              <span class="lock-weather-dot">\u00b7</span>
              <span class="lock-weather-place">${current?.place ?? ""}</span>
            </div>
          </div>
          ${today === null ? nothing : html`
            <div class="lock-tile lock-glass lock-today" data-role="live">
              <div class="lock-today-head">
                <span class="lock-today-eyebrow">Today</span>
                <div class="lock-today-bar"><i style=${"width:" + String(today.total > 0 ? Math.round((today.done / today.total) * 100) : 0) + "%"}></i></div>
                <span class="lock-today-done">${today.done} of ${today.total} done</span>
              </div>
              ${today.next === null ? nothing : html`
                <div class="lock-today-next">
                  <span class="lock-today-next-text">${"next: " + today.next.title}</span>
                  <span class="lock-today-meta" ?hidden=${today.next.project === null}>
                    <span class="lock-dot" style=${today.next.project === null ? "" : "background:" + today.next.project.color}></span>
                    <span class="lock-today-project">${today.next.project?.name ?? ""}</span>
                  </span>
                </div>`}
            </div>`}
          ${summary.total === 0 ? nothing : html`
            <div class="lock-tile lock-hub" data-role="live">
              <span class="lock-hub-eyebrow">Messages</span>
              <span class="lock-hub-big">${summary.total + " new"}</span>
              <div class="lock-hub-apps">${summary.apps.map((app) => hubSquare(app))}</div>
            </div>`}
          ${projects.map((project) => html`
            <div class="lock-tile lock-project" data-role="live" style=${"--tile:" + project.color}>
              <div class="lock-live">
                <span class="lock-line lock-dim">${project.open + " open"}</span>
                ${project.next === null ? nothing : html`<span class="lock-line lock-clip">${project.next}</span>`}
              </div>
              <span class="lock-name">${project.name}</span>
            </div>`)}
        </div>
      </div>
      <div class="lock-hint" ?hidden=${pinShown}>
        <span class="lock-hint-text">Swipe up to unlock</span>
        <button type="button" class="lock-handle" aria-label="Unlock" @click=${() => void this._goOn()}>
          <lc-icon name="os-lock"></lc-icon>
        </button>
      </div>
      <div class="lock-pin" ?hidden=${!pinShown}>
        <div class="lock-pin-time">${clockText(now)}</div>
        <div class="lock-eyebrow">Enter PIN</div>
        <div class=${"lock-pin-dots" + (lock.pinWrong.value ? " wrong" : "")}>${[...digits].map(() => html`<span class="lock-pin-dot"></span>`)}</div>
        <div class=${"lock-pin-pad" + (lock.pinWaiting.value ? " waiting" : "")}>
          ${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => pinKey(digit, disabled))}
          <span class="lock-pin-key blank"></span>
          ${pinKey("0", disabled)}
          <button type="button" class="lock-pin-key" aria-label="Backspace" ?disabled=${disabled}
            @pointerdown=${(/** @type {PointerEvent} */ event) => { event.preventDefault(); lock.backspace(); }}
            @click=${(/** @type {MouseEvent} */ event) => { if (event.detail === 0) lock.backspace(); }}><lc-icon name="os-backspace"></lc-icon></button>
        </div>
        <div class="lock-pin-error">${lock.pinError.value}</div>
        <button type="button" class="lock-pin-cancel" @click=${() => lock.cancelPin()}>Cancel</button>
      </div>
    `;
  }
}

View.register("carlos-lock", LockView);
