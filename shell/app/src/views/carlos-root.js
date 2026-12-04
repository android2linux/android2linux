/**
 * @file The shell's root: every layer of the page, and what the controllers' state says about the
 * document as a whole, bound here so no controller touches the page (CONVENTIONS.md): the size class
 * and the zoom, the theme's properties and scheme, the appearance (tiles, wallpaper, typeface,
 * navigation buttons, the developer menu), the body's classes (`locked`, `unlocking`, `covered`,
 * `home`). It also holds back a phone's long-press menu outside fields (Chromium's Back, Reload and
 * Inspect, which a phone's shell never shows; the developer menu lets it through), hands the
 * website's messages to the look, locks a phone once at the start, and takes the focus off whatever
 * had it when the phone locks. The person's activity, the power key and the page's visibility go to
 * the power and weather controllers; the person's reduced-motion choice to the system's.
 */
import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { effect } from "@lightstart/light/signals";
import appearance from "../controllers/appearance.js";
import call from "../controllers/call.js";
import lock from "../controllers/lock.js";
import look from "../controllers/look.js";
import power, { ACTIVITY } from "../controllers/power.js";
import system from "../controllers/system.js";
import weather from "../controllers/weather.js";
import windows from "../controllers/windows.js";

class Root extends View {
  connected() {
    const page = document.documentElement;
    const body = document.body;
    const bound = [
      effect(() => {
        page.dataset.size = system.size.value;
        const zoom = system.zoom.value;
        page.style.zoom = zoom === 1 ? "" : String(zoom);
      }),
      effect(() => {
        for (const [name, value] of Object.entries(look.vars.value)) page.style.setProperty(name, value);
        page.dataset.scheme = look.theme.value.scheme;
        page.dataset.colors = look.theme.value.id;
      }),
      effect(() => {
        page.dataset.tiles = appearance.tiles.value;
        page.style.setProperty("--wallpaper", 'url("' + appearance.wallpaperUrl.value + '")');
        page.style.setProperty("--font", appearance.fontFamily.value);
        page.dataset.navbuttons = appearance.navButtons.value;
        if (appearance.devMenu.value) page.dataset.devmenu = "on";
        else delete page.dataset.devmenu;
      }),
      effect(() => {
        body.classList.toggle("covered", windows.covered.value);
        body.classList.toggle("home", windows.front.value === null);
      }),
      effect(() => {
        const locked = lock.locked.value;
        body.classList.toggle("locked", locked);
        body.classList.toggle("unlocking", lock.leaving.value);
        if (locked && document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }),
      effect(() => lock.lockAtStart()),
      effect(() => body.classList.toggle("in-call", call.call.value !== null)),
    ];
    this.$own(() => {
      for (const binding of bound) binding.dispose();
    });
    document.addEventListener("contextmenu", this._holdMenu, true);
    this.$own(() => document.removeEventListener("contextmenu", this._holdMenu, true));
    window.addEventListener("message", this._message);
    this.$own(() => window.removeEventListener("message", this._message));
    for (const name of ACTIVITY) document.addEventListener(name, this._activity, true);
    this.$own(() => {
      for (const name of ACTIVITY) document.removeEventListener(name, this._activity, true);
    });
    document.addEventListener("keydown", this._powerKey, true);
    this.$own(() => document.removeEventListener("keydown", this._powerKey, true));
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const followMotion = () => {
      system.reducedMotion.value = motion.matches;
    };
    followMotion();
    motion.addEventListener("change", followMotion);
    this.$own(() => motion.removeEventListener("change", followMotion));
    document.addEventListener("visibilitychange", this._visibility);
    this.$own(() => document.removeEventListener("visibilitychange", this._visibility));
  }

  _activity = () => power.activity();

  /** @param {KeyboardEvent} event */
  _powerKey = (event) => {
    if (event.key !== "Power") return;
    event.preventDefault();
    power.powerKey();
  };

  _visibility = () => weather.visible(document.visibilityState !== "hidden");

  /** @param {Event} event */
  _holdMenu = (event) => {
    if (system.size.value !== "compact" || appearance.devMenu.value) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, [contenteditable]") !== null) return;
    event.preventDefault();
  };

  /** @param {MessageEvent} event */
  _message = (event) => look.heard(event.origin, event.data);

  render() {
    return html`
      <carlos-boot id="boot" aria-hidden="true"></carlos-boot>
      <div id="wallpaper" aria-hidden="true"></div>
      <carlos-desktop-icons id="desktop-icons" class="desk"></carlos-desktop-icons>
      <carlos-windows id="windows"></carlos-windows>
      <carlos-start id="start-menu"></carlos-start>
      <carlos-desktop-start id="desktop-start"></carlos-desktop-start>
      <carlos-taskbar id="taskbar"></carlos-taskbar>
      <carlos-statusbar id="statusbar" class="statusbar"></carlos-statusbar>
      <carlos-search hidden></carlos-search>
      <carlos-notification></carlos-notification>
      <carlos-quick hidden></carlos-quick>
      <carlos-call></carlos-call>
      <carlos-switcher></carlos-switcher>
      <carlos-lock id="lock"></carlos-lock>
      <carlos-powersheet></carlos-powersheet>
      <carlos-volume-hud></carlos-volume-hud>
      <carlos-screen-flash></carlos-screen-flash>
      <carlos-screen-dim></carlos-screen-dim>
      <carlos-keyboard id="keyboard" hidden></carlos-keyboard>
      <carlos-onboarding></carlos-onboarding>
      <carlos-navbar id="navbar" class="navbar"></carlos-navbar>
    `;
  }
}

View.register("carlos-root", Root);
