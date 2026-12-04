/**
 * @file The pieces every Settings page draws: a row, a group, a value at the end, a button, a
 * switch and the slider. They keep the old shell's class names, so `styles/flat.css`,
 * `styles/settings-compact.css` and `styles/settings-security.css` draw them unchanged.
 */
import { html, nothing } from "@lightstart/light/html";
import settings from "../controllers/settings.js";
import { signalShown } from "../lib/settings.js";

/** @typedef {ReturnType<typeof html>} Template */

/** @param {string} text @param {boolean} [long] @returns {Template} */
export const valueText = (text, long = false) => html`<div class=${"settings-row-value" + (long ? " settings-row-value-long" : "")}>${text}</div>`;

/** @param {...unknown} children @returns {Template} */
export const endBox = (...children) => html`<div class="settings-row-end">${children}</div>`;

/**
 * @param {string} label
 * @param {string} caption
 * @param {unknown} [end]
 * @param {string} [error]
 * @returns {Template}
 */
export const item = (label, caption, end, error) => html`
  <div class="settings-item">
    <div class="settings-row">
      <div class="settings-row-text">
        <div class="settings-row-label">${label}</div>
        ${typeof caption === "string" && caption.length > 0 ? html`<div class="settings-row-caption">${caption}</div>` : nothing}
      </div>
      ${end === undefined || end === null ? nothing : end}
    </div>
    ${typeof error === "string" && error.length > 0 ? html`<div class="settings-error">${error}</div>` : nothing}
  </div>
`;

/**
 * @param {string} label
 * @param {string} caption
 * @param {unknown} end
 * @param {() => void} onClick
 * @param {boolean} [busy]
 * @returns {Template}
 */
export const actionItem = (label, caption, end, onClick, busy = false) => html`
  <div class="settings-item">
    <div class="settings-row settings-row-action" aria-disabled=${busy ? "true" : nothing} @click=${busy ? null : onClick}>
      <div class="settings-row-text">
        <div class="settings-row-label">${label}</div>
        ${typeof caption === "string" && caption.length > 0 ? html`<div class="settings-row-caption">${caption}</div>` : nothing}
      </div>
      ${end === undefined || end === null ? nothing : end}
    </div>
  </div>
`;

/**
 * @param {string | null} eyebrow
 * @param {ReadonlyArray<unknown>} entries
 * @returns {Template}
 */
export const group = (eyebrow, entries) => html`
  <div class="settings-group">
    ${typeof eyebrow === "string" && eyebrow.length > 0 ? html`<div class="settings-eyebrow">${eyebrow}</div>` : nothing}
    <div class="settings-rows">${entries}</div>
  </div>
`;

/**
 * @param {string} label
 * @param {(() => void) | null} onClick
 * @param {{ primary?: boolean, disabled?: boolean }} [options]
 * @returns {Template}
 */
export const button = (label, onClick, { primary = false, disabled = false } = {}) => html`
  <lc-button class="settings-btn" variant=${primary ? "primary" : nothing} ?disabled=${disabled} @click=${disabled ? null : onClick}>${label}</lc-button>
`;

/**
 * @param {boolean} on
 * @param {string} label
 * @param {boolean} busy
 * @param {() => void} onClick
 * @returns {Template}
 */
export const toggle = (on, label, busy, onClick) => html`
  <lc-switch ?checked=${on} ?disabled=${busy} aria-label=${label} @change=${onClick}></lc-switch>
`;

/**
 * A choice among a few (Light's lc-segmented, dressed by the theme).
 * @param {ReadonlyArray<{ value: string, label: string }>} options
 * @param {string} current
 * @param {(value: string) => void} pick
 * @param {boolean} [disabled]
 * @returns {Template}
 */
export const choices = (options, current, pick, disabled = false) => html`
  <lc-segmented class="settings-seg" block .options=${options} value=${current} ?disabled=${disabled}
    @change=${(/** @type {CustomEvent<{ value: string }>} */ event) => pick(String(event.detail.value))}></lc-segmented>
`;

/** @param {string} [extra] @returns {Template} */
export const checkIcon = (extra = "") => html`
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class=${"settings-wifi-check" + (extra.length > 0 ? " " + extra : "")}>
    <path d="M5 12.5l4.5 4.5L19 7"></path>
  </svg>
`;

/** @param {number} value @returns {Template} */
export const signalIcon = (value) => {
  const shown = signalShown(value);
  return html`
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label=${"Signal " + String(Math.round(value)) + "%"}>
      <path d="M9 16a5 5 0 0 1 6 0" stroke-opacity=${shown[0] ? "1" : "0.25"}></path>
      <path d="M5.5 12.5a10 10 0 0 1 13 0" stroke-opacity=${shown[1] ? "1" : "0.25"}></path>
      <path d="M2 9a15 15 0 0 1 20 0" stroke-opacity=${shown[2] ? "1" : "0.25"}></path>
    </svg>
  `;
};

/** @param {string} name @returns {Template} */
export const pageIcon = (name) => {
  if (name !== "volume") return html`<lc-icon name=${"os-" + (name)}></lc-icon>`;
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"></path><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg>`;
};

/** @type {string | null} */
let activeSlider = null;

/**
 * @param {PointerEvent} event
 * @param {HTMLElement} track
 * @returns {number}
 */
const valueAt = (event, track) => {
  const rect = track.getBoundingClientRect();
  const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
  return ratio * 100;
};

/**
 * The old shell's slider: it paints as the pointer moves, tells the backend at most every 100 ms,
 * and once more on release so the value the finger left is the value the device keeps.
 * @param {"volume" | "brightness"} kind
 * @param {number} level
 * @param {number} min
 * @returns {Template}
 */
export const slider = (kind, level, min) => html`
  <div class="settings-slider">
    <div
      class="settings-track"
      tabindex="0"
      role="slider"
      aria-valuemin=${String(min)}
      aria-valuemax="100"
      aria-valuenow=${String(Math.round(level))}
      @pointerdown=${(/** @type {PointerEvent} */ event) => {
        event.preventDefault();
        const track = /** @type {HTMLElement} */ (event.currentTarget);
        track.setPointerCapture(event.pointerId);
        activeSlider = kind;
        settings.previewLevel(kind, valueAt(event, track));
      }}
      @pointermove=${(/** @type {PointerEvent} */ event) => {
        if (activeSlider !== kind) return;
        const track = /** @type {HTMLElement} */ (event.currentTarget);
        settings.previewLevel(kind, valueAt(event, track));
      }}
      @pointerup=${(/** @type {PointerEvent} */ event) => {
        if (activeSlider !== kind) return;
        activeSlider = null;
        settings.commitLevel(kind, valueAt(event, /** @type {HTMLElement} */ (event.currentTarget)));
      }}
      @pointercancel=${(/** @type {PointerEvent} */ event) => {
        if (activeSlider !== kind) return;
        activeSlider = null;
        settings.commitLevel(kind, valueAt(event, /** @type {HTMLElement} */ (event.currentTarget)));
      }}
      @keydown=${(/** @type {KeyboardEvent} */ event) => {
        let next = level;
        if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = level - 5;
        else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = level + 5;
        else if (event.key === "Home") next = min;
        else if (event.key === "End") next = 100;
        else return;
        event.preventDefault();
        settings.previewLevel(kind, next);
        settings.commitLevel(kind, next);
      }}
    >
      <div class="settings-track-line"><i class="settings-fill" style=${"width:" + String(Math.round(level)) + "%"}></i></div>
    </div>
  </div>
`;
