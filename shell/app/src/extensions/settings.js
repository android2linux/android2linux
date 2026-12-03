import { defineExtension } from "@lightstart/app";
import { PAGES } from "../lib/settings.js";
import { apps, settingsPages } from "../slots.js";

export default defineExtension({
  name: "settings",
  fills: [
    apps.entry({
      id: "settings",
      kind: "shell",
      name: "Settings",
      description: "Change how this machine works.",
      icon: { name: "app-settings", url: "", file: "", text: "", ink: false },
      color: "#4d5b70",
      categories: ["Utility"],
      layouts: ["phone", "desktop"],
      entry: "",
      window: { width: 1200, height: 860, bare: false },
      adapter: null,
      uses: [],
      version: "",
      lock: null,
      home: null,
      source: "shell",
      tested: [],
      order: 3,
    }),
    ...PAGES.map((page) => settingsPages.entry(page)),
  ],
});
