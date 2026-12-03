import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "browser",
  fills: [apps.entry({
    id: "browser",
    kind: "shell",
    name: "Browser",
    description: "Browse the web.",
    icon: { name: "app-browser", url: "", file: "", text: "", ink: false },
    color: "#0050ef",
    categories: ["Network"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 1440, height: 900, bare: true },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    titleClass: "tabbar",
    maximized: true,
    order: 1,
  })],
});
