import { defineApp } from "@lightstart/app";

export default defineApp({
  name: "carlos-os",
  title: "carlOS",
  host: "web",
  root: "carlos-root",
  scheme: "dark",
  stores: {
    main: { adapter: "indexeddb" },
    session: { adapter: "memory" },
  },
  args: {
    backend: { choices: ["native", "demo"], description: "Which backend answers: the phone's own, or the demo in the tab" },
    boot: { choices: ["normal", "fast", "replay"], default: "normal", description: "The boot sequence: in full, at once, or replayed without using up the first run" },
    onboarding: { flag: true, description: "Run the first-use steps, from an empty person" },
    open: { description: "An app to open once Start is up" },
    theme: { choices: ["solid", "glass", "tinted", "dark", "mustache"], description: "A theme for this visit" },
    background: { description: "A background for this visit, by id" },
    accent: { description: "An accent colour for this visit, as hex without the #" },
    look: { choices: ["palette"], description: "A preset look for the tiles" },
    lock: { description: "A lock screen for this visit, by id" },
    lockColor: { description: "A ground colour for the lock screen this visit, as hex without the #" },
    lockInk: { description: "An ink colour for the lock screen this visit, as hex without the #" },
    lockFont: { description: "A typeface for the lock screen this visit, by id" },
    home: { description: "A home for this visit: a home package's id, or tiles" },
    homeColor: { description: "A ground colour for the home this visit, as hex without the #" },
    homeInk: { description: "An ink colour for the home this visit, as hex without the #" },
    homeOptions: { description: "The home's own settings for this visit, as option:choice pairs (layout:words,marks:glyph)" },
    setup: { choices: ["skip"], description: "skip: start set up, without the first-use steps" },
    unlock: { choices: ["auto"], description: "auto: unlock a moment after the boot, for a demo" },
  },
});
