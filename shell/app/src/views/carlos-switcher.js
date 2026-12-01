import View from "@lightstart/light";
import switcher from "../controllers/switcher.js";
import windows from "../controllers/windows.js";
import { appById } from "../lib/apps.js";
import { attachSwitcher } from "../lib/switcher.js";

class SwitcherView extends View {
  connected() {
    this.id = "switcher";
    this.hidden = true;
    const area = () => /** @type {HTMLElement} */ (document.getElementById("windows") ?? this);
    const cards = attachSwitcher({
      element: this,
      area,
      frameOf: (id) => /** @type {HTMLElement | null} */ (area().querySelector(`.fwin[data-app="${id}"]`)),
      ordered: () => switcher.ordered(),
      focused: () => windows.focused.value,
      appName: (id) => appById(id)?.name ?? id,
      appIcon: (id) => appById(id)?.icon ?? id,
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
