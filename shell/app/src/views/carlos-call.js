import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import call from "../controllers/call.js";
import { avatarColour, callStateText, initialOf } from "../lib/phone.js";

const DIAL_KEYS = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", "0"],
  ["#", ""],
];

class CallScreen extends View {
  /** @param {string} className @param {string} label @param {string} glyph @param {() => void} onClick */
  action(className, label, glyph, onClick) {
    return html`
      <button class=${className} type="button" aria-label=${label} @click=${onClick}>
        <lc-icon name=${"os-" + (glyph)}></lc-icon><span>${label}</span>
      </button>
    `;
  }

  actions() {
    const callInfo = call.call.value;
    if (callInfo === null) return html`<div class="actions"></div>`;
    if (callInfo.state === "ringing")
      return html`
        <div class="actions">
          <div class="callend">
            ${this.action("decline", "Decline", "hangup", () => call.hangup())}
            ${this.action("answer", "Answer", "phone", () => call.answer())}
          </div>
        </div>
      `;

    if (callInfo.state === "dialing")
      return html`
        <div class="actions">
          <div class="callend">${this.action("end", "End call", "hangup", () => call.hangup())}</div>
        </div>
      `;

    if (callInfo.state === "active" || callInfo.state === "held") {
      const audio = call.audio.value;
      const keypadOpen = call.keypadOpen.value;
      return html`
        <div class="actions">
          ${keypadOpen ? html`
            <div class="call-dialpad">
              ${DIAL_KEYS.map(([digit, letters]) => key(digit, html`
                <button type="button" aria-label=${digit} @click=${() => call.sendTones(digit)}>
                  <span>${digit}</span><small>${letters.length > 0 ? letters : "\u00a0"}</small>
                </button>
              `))}
            </div>
          ` : nothing}
          <div class="callbtns">
            ${this.action(audio.speaker ? "on" : "", "Speaker", "volume", () => call.setAudio(!audio.speaker, audio.muted))}
            ${this.action(audio.muted ? "on" : "", "Mute", "micoff", () => call.setAudio(audio.speaker, !audio.muted))}
            ${this.action(keypadOpen ? "on" : "", "Keypad", "keypad", () => call.toggleKeypad())}
          </div>
          <div class="callend">${this.action("end", "End call", "hangup", () => call.hangup())}</div>
        </div>
      `;
    }
    return html`<div class="actions"></div>`;
  }

  render() {
    const callInfo = call.call.value;
    if (callInfo === null) return nothing;
    const name = typeof callInfo.name === "string" && callInfo.name.length > 0 ? callInfo.name : "";
    return html`
      <div class=${"callscreen" + (call.keypadOpen.value ? " keypad-open" : "")}>
        <div class="state">${callStateText(callInfo, call.now.value)}</div>
        <div class="caller">${name.length > 0 ? name : callInfo.number}</div>
        <div class="line">${"mobile · " + callInfo.number}</div>
        ${name.length > 0
          ? html`<div class="photo" style=${"background:" + avatarColour(name)}>${initialOf(name)}</div>`
          : html`<div class="photo" style="background:var(--color-surface)"><lc-icon name="os-user"></lc-icon></div>`}
        <div class="space"></div>
        ${this.actions()}
      </div>
    `;
  }
}

View.register("carlos-call", CallScreen);
