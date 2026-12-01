import View from "@lightstart/light";
import { html, key, nothing } from "@lightstart/light/html";
import { appUrl } from "@lightstart/app";
import app from "../app.js";
import appearance from "../controllers/appearance.js";
import onboarding from "../controllers/onboarding.js";
import { BACKGROUNDS, FONTS, THEMES, backgroundFile } from "../lib/appearance.js";
import { animate } from "../lib/motion.js";
import { HINTS, SUGGESTIONS, STEP_COUNT, firstNameOf, primaryLabel } from "../lib/onboarding.js";

const NAME = app.title ?? app.name;
const SWIPE_EDGE = 80;
const SWIPE_DISTANCE = 60;

class OnboardingView extends View {
  /** @type {number | null} */
  _lastStep = null;
  _wasShown = false;
  _closing = false;
  _custom = "";
  /** @type {{ x: number, y: number } | null} */
  _swipe = null;
  _day = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  connected() {
    this.classList.add("onboarding");
    this.setAttribute("role", "dialog");
    this.setAttribute("aria-modal", "true");
    this.setAttribute("aria-label", "Set up " + NAME);
    this.addEventListener("pointerdown", (/** @type {PointerEvent} */ event) => {
      this._swipe = { x: event.clientX, y: event.clientY };
    });
    this.addEventListener("pointerup", (/** @type {PointerEvent} */ event) => {
      const start = this._swipe;
      this._swipe = null;
      if (start === null) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (start.x < SWIPE_EDGE && dx > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) onboarding.backStep();
    });
  }

  updated() {
    const shown = onboarding.shown.value;
    this.hidden = !shown && onboarding.hint.value === null;
    if (shown) this.id = "onboarding";
    else this.removeAttribute("id");
    const opened = shown && !this._wasShown;
    this._wasShown = shown;
    const step = onboarding.step.value;
    if (shown && (opened || this._lastStep !== step)) {
      this._animateStep(this._lastStep === null ? 1 : step >= this._lastStep ? 1 : -1);
      this._lastStep = step;
    }
    if (!shown) this._lastStep = null;
    if (onboarding.closing.value && !this._closing) {
      this._closing = true;
      const fold = animate(this, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.96)" }], { duration: "page", easing: "ease-in", fill: "both" });
      void fold.finished.then(() => onboarding.complete(), () => undefined);
    }
    if (!onboarding.closing.value) {
      if (this._closing) for (const animation of this.getAnimations()) animation.cancel();
      this._closing = false;
    }
  }

  /** @param {number} direction */
  _animateStep(direction) {
    const step = this.querySelector(".onboarding-step");
    if (!(step instanceof HTMLElement)) return;
    animate(
      step,
      direction > 0
        ? [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }]
        : [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }],
      { duration: "page", easing: "ease", fill: "backwards" },
    );
  }

  dots() {
    const step = onboarding.step.value;
    return html`<div class="onboarding-dots">${Array.from({ length: STEP_COUNT }, (_, index) => html`<span class=${"onboarding-dot" + (index === step ? " on" : "")}></span>`)}</div>`;
  }

  foot() {
    const step = onboarding.step.value;
    const primary = step === STEP_COUNT - 1
      ? () => void onboarding.finish()
      : step === 1
        ? () => {
            void onboarding.savePerson();
            onboarding.nextStep();
          }
        : () => onboarding.nextStep();
    return html`<div class="onboarding-foot">
      ${step === 3 ? html`<button type="button" class="onboarding-skip" @click=${() => onboarding.goTo(4)}>Skip</button>` : nothing}
      <button type="button" class="onboarding-primary" @click=${primary}>${primaryLabel(step)}</button>
    </div>`;
  }

  stepHello() {
    return html`<div class="onboarding-step" data-step="hello">
      <h1 class="onboarding-title">${NAME}</h1>
      <p class="onboarding-lead">Let's make this phone yours.</p>
      <div class="onboarding-line">
        <button type="button" class="onboarding-quiet" @click=${(/** @type {Event} */ event) => {
          const note = /** @type {HTMLElement} */ (event.currentTarget).parentElement?.nextElementSibling;
          if (note instanceof HTMLElement) note.hidden = false;
        }}>English · US keyboard · Change</button>
      </div>
      <p class="onboarding-note" hidden>More languages come with the next update</p>
    </div>`;
  }

  personPreview() {
    const picture = onboarding.picture.value;
    const url = picture !== null ? picture : appUrl("/assets/wallpapers/" + backgroundFile(appearance.background.value));
    const name = onboarding.name.value.trim().length > 0 ? onboarding.name.value.trim() : "You";
    return html`<div class="onboarding-person" style=${"--person-picture:url(\"" + url + "\")"}>
      <span class="onboarding-person-greet">Good afternoon</span>
      <span class="onboarding-person-name">${name}</span>
      <span class="onboarding-person-day">${this._day}</span>
    </div>`;
  }

  stepYou() {
    const picture = onboarding.picture.value;
    return html`<div class="onboarding-step" data-step="you">
      <h2 class="onboarding-heading">What should we call you?</h2>
      <input type="text" class="onboarding-field" placeholder="Your name" aria-label="Your name" .value=${onboarding.name.value}
        @input=${(/** @type {Event} */ event) => { onboarding.name.value = /** @type {HTMLInputElement} */ (event.target).value; }} />
      ${this.personPreview()}
      <div class="onboarding-pictures">
        <button type="button" class=${"onboarding-picture" + (picture === null ? " on" : "")} aria-pressed=${picture === null ? "true" : "false"}
          @click=${() => onboarding.choosePicture(null)}>Use my background</button>
        <button type="button" class=${"onboarding-picture" + (picture !== null ? " on" : "")} aria-pressed=${picture !== null ? "true" : "false"}
          @click=${() => void onboarding.openPhotos()}>Choose a photo</button>
      </div>
    </div>`;
  }

  /** @param {number} width */
  preview(width) {
    return html`<carlos-preview .width=${width} .name=${onboarding.name.value} .picture=${onboarding.picture.value ?? ""}></carlos-preview>`;
  }

  stepYours() {
    const background = appearance.background.value;
    const theme = appearance.theme.value;
    const font = appearance.font.value;
    return html`<div class="onboarding-step" data-step="yours">
      <h2 class="onboarding-heading">Make it yours</h2>
      <div class="onboarding-preview">${this.preview(180)}</div>
      <div class="onboarding-section">
        <div class="onboarding-eyebrow">Background</div>
        <div class="onboarding-backgrounds">${BACKGROUNDS.map((entry) => key(entry.id, html`
          <button type="button" class=${"onboarding-background" + (entry.id === background ? " on" : "")} data-id=${entry.id}
            aria-label=${entry.name} aria-pressed=${entry.id === background ? "true" : "false"} @click=${() => void appearance.setBackground(entry.id)}>
            <img src=${appUrl("/assets/wallpapers/thumbs/" + entry.file)} alt="" loading="lazy">
          </button>`))}</div>
      </div>
      <div class="onboarding-section">
        <div class="onboarding-eyebrow">Theme</div>
        <div class="onboarding-themes">${THEMES.map((entry) => html`
          <button type="button" class=${"onboarding-theme" + (entry.id === theme ? " on" : "")} data-id=${entry.id}
            aria-pressed=${entry.id === theme ? "true" : "false"} @click=${() => void appearance.setTheme(entry.id)}>${entry.name}</button>`)}</div>
      </div>
      <div class="onboarding-section">
        <div class="onboarding-eyebrow">Type</div>
        <div class="onboarding-fonts">${FONTS.map((entry) => html`
          <button type="button" class=${"onboarding-font" + (entry.id === font ? " on" : "")} data-id=${entry.id}
            aria-label=${entry.name} aria-pressed=${entry.id === font ? "true" : "false"} style=${"font-family:\"" + entry.family + "\", sans-serif"}
            @click=${() => void appearance.setFont(entry.id)}>
            <span class="onboarding-font-aa">Aa</span><span class="onboarding-font-name">${entry.name}</span>
          </button>`)}</div>
      </div>
    </div>`;
  }

  /** @param {string} name */
  projectChip(name) {
    const projects = onboarding.projects.value;
    const on = projects.includes(name);
    return html`<button type="button" class=${"onboarding-chip" + (on ? " on" : "")} data-name=${name}
      aria-pressed=${on ? "true" : "false"} ?disabled=${!on && projects.length >= 3}
      @click=${() => onboarding.addProject(name)}>${name}</button>`;
  }

  _addProject() {
    if (!onboarding.addProject(this._custom)) return;
    this._custom = "";
    this.$requestUpdate();
  }

  stepWork() {
    const projects = onboarding.projects.value;
    const extra = projects.filter((name) => !SUGGESTIONS.includes(name));
    return html`<div class="onboarding-step" data-step="work">
      <h2 class="onboarding-heading">What are you working on?</h2>
      <p class="onboarding-lead">Choose up to three.</p>
      <div class="onboarding-chips">${[...SUGGESTIONS, ...extra].map((name) => key(name, this.projectChip(name)))}</div>
      <div class="onboarding-custom">
        <input type="text" class="onboarding-field" placeholder="Something else" aria-label="Another project" .value=${this._custom}
          @input=${(/** @type {Event} */ event) => { this._custom = /** @type {HTMLInputElement} */ (event.target).value; }}
          @keydown=${(/** @type {KeyboardEvent} */ event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            this._addProject();
          }} />
        <button type="button" class="onboarding-add" @click=${() => this._addProject()}>Add</button>
      </div>
    </div>`;
  }

  stepReady() {
    const first = firstNameOf(onboarding.name.value);
    return html`<div class="onboarding-step" data-step="ready">
      <h1 class="onboarding-title">${first.length > 0 ? "You're ready, " + first : "You're ready"}</h1>
      <p class="onboarding-lead">This is your phone now.</p>
      <div class="onboarding-preview onboarding-ready-preview">${this.preview(220)}</div>
    </div>`;
  }

  photoSheet() {
    const photos = onboarding.photos.value;
    return html`<div class="onboarding-sheet">
      <div class="onboarding-sheet-panel">
        <div class="onboarding-sheet-head">
          <h3 class="onboarding-sheet-title">Choose a photo</h3>
          <button type="button" class="onboarding-sheet-cancel" @click=${() => onboarding.closePhotos()}>Cancel</button>
        </div>
        <div class="onboarding-sheet-grid">
          ${onboarding.photoLoading.value
            ? nothing
            : photos.length === 0
              ? html`<p class="onboarding-note">No photos yet.</p>`
              : photos.map((thumb) => key(thumb.name, html`
                <button type="button" class="onboarding-sheet-photo" aria-label=${"Photo " + thumb.name} @click=${() => onboarding.pickPhoto(thumb.data)}>
                  <img src=${thumb.data} alt="">
                </button>`))}
        </div>
      </div>
    </div>`;
  }

  hints() {
    const index = onboarding.hint.value;
    if (index === null) return nothing;
    return html`<div class="onboarding-hints">
      <button type="button" class="onboarding-hint" @click=${() => onboarding.advanceHint()}>${HINTS[index] ?? ""}</button>
    </div>`;
  }

  render() {
    const shown = onboarding.shown.value;
    const hint = onboarding.hint.value;
    const closing = onboarding.closing.value;
    if (!shown && hint === null && !closing) return nothing;
    const step = onboarding.step.value;
    return html`
      ${shown ? html`<div class="onboarding-panel">
        ${this.dots()}
        <div class="onboarding-body">
          ${step === 0 ? this.stepHello() : step === 1 ? this.stepYou() : step === 2 ? this.stepYours() : step === 3 ? this.stepWork() : this.stepReady()}
        </div>
        ${this.foot()}
      </div>` : nothing}
      ${shown && onboarding.photoShown.value ? this.photoSheet() : nothing}
      ${this.hints()}
    `;
  }
}

View.register("carlos-onboarding", OnboardingView);
