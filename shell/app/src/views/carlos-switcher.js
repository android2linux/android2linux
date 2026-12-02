import View from "@lightstart/light";
import switcher from "../controllers/switcher.js";
import windows from "../controllers/windows.js";
import { appById } from "../lib/apps.js";
import apps from "../controllers/apps.js";
import { appMark } from "../lib/installed.js";
import { attachSwitcher } from "../lib/switcher.js";

class SwitcherView extends View {
  connected() {
    this.id = "switcher";
    this.hidden = true;
    const area = () => /** @type {HTMLElement} */ (document.getElementById("windows") ?? this);
    /** @param {string} id */
    const record = (id) => apps.appOfWindow(id);
    const cards = attachSwitcher({
      element: this,
      area,
      frameOf: (id) => /** @type {HTMLElement | null} */ (area().querySelector(`.fwin[data-app="${id}"]`)),
      ordered: () => switcher.ordered(),
      focused: () => windows.focused.value,
      appName: (id) => record(id)?.name ?? appById(id)?.name ?? id,
      appIcon: (id) => appById(id)?.icon ?? record(id)?.icon.name ?? "apps",
      appIconView: (id) => {
        const found = record(id);
        return found === null ? null : appMark(found);
      },
      focus: (id) => windows.focus(id),
      close: (id) => windows.close(id),
      openCount: () => windows.list.value.length,
    });
    switcher.drive = cards;
    this.$own(() => {
      cards.dispose();
      switcher.drive = null;
    });
  }
}

View.register("carlos-switcher", SwitcherView);
