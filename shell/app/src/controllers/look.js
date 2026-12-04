/**
 * @file The whole look (design/GUIDELINES.md, "Colour" and "Layouts"): the system theme every
 * surface takes, and the layout, the lock screen and home that belong together. It sets the theme's
 * roles and app palette on the page, gives lock screens and homes what they draw with, and, on the
 * demo backend in a tab, follows what the website framing the phone asks as it runs (not saved).
 * The address bar tries a theme, a colour or a layout without saving it (`theme`, `themeColor`,
 * `themeInk`, `accent`, `layout`).
 */
import { Controller } from "@lightstart/light/controller/class";
import { computed, effect, signal } from "@lightstart/light/signals";
import app from "../app.js";
import preferences from "./preferences.js";
import { fontStack } from "../lib/appearance.js";
import { isNative } from "../lib/backend/index.js";
import { layoutOf } from "../lib/layouts.js";
import { fontFileOf, lockFontOf } from "../lib/lock-look.js";
import { lookMessageOf, packageThemeOf, setCurrentTheme, themeOf, themeVars } from "../lib/theme.js";

class Look extends Controller {
  /** What the website asked of the phone in this tab. @type {import("@lightstart/light/signals").Signal<{ theme: string, layout: string }>} */
  visit = signal({ theme: "", layout: "" });

  theme = computed(() =>
    themeOf(this.visit.value.theme || app.args.string("theme") || preferences.saved.value?.theme, {
      ground: app.args.string("themeColor"),
      ink: app.args.string("themeInk"),
      accent: app.args.string("accent"),
    }),
  );

  layout = computed(() => layoutOf(this.visit.value.layout || app.args.string("layout") || preferences.saved.value?.layout));

  /** The typeface lock screens and homes draw with: the lock's choice. @type {import("@lightstart/light/signals").Computed<{ font: string, fontUrl: string }>} */
  face = computed(() => {
    const id = lockFontOf(preferences.saved.value?.lockFont, app.args.string("lockFont"));
    const file = fontFileOf(id);
    return { font: fontStack(id), fontUrl: file.length > 0 ? "/.carlos/fonts/" + file : "" };
  });

  /** What a lock screen or a home is given of the theme. @type {import("@lightstart/light/signals").Computed<import("../lib/theme.js").PackageTheme>} */
  packageTheme = computed(() => packageThemeOf(this.theme.value, this.face.value));

  constructor() {
    super("look");
  }

  connected() {
    if (typeof document === "undefined") return null;
    const applied = effect(() => {
      const theme = this.theme.value;
      setCurrentTheme(theme);
      const root = document.documentElement;
      for (const [name, value] of Object.entries(themeVars(theme))) root.style.setProperty(name, value);
      root.dataset.scheme = theme.scheme;
      root.dataset.colors = theme.id;
    });
    this.$own(() => applied.dispose());
    if (!isNative() && typeof window !== "undefined") {
      const listen = (/** @type {MessageEvent} */ event) => {
        const asked = lookMessageOf(event.origin, event.data);
        if (asked !== null) this.visit.value = asked;
      };
      window.addEventListener("message", listen);
      this.$own(() => window.removeEventListener("message", listen));
    }
    return null;
  }

  /** @param {string} id */
  setTheme(id) {
    return preferences.save({ theme: id });
  }

  /** A layout brings its own lock screen and home: what was picked apart from the last one goes. @param {string} id */
  setLayout(id) {
    return preferences.save({ layout: id, lockLook: "", homeLook: "" });
  }
}

export default new Look();
