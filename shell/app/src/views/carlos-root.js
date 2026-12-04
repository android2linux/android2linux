import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import appearance from "../controllers/appearance.js";
import system from "../controllers/system.js";
import windows from "../controllers/windows.js";

class Root extends View {
  connected() {
    void appearance.$ready;
    void system.$ready;
    void windows.$ready;
  }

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
