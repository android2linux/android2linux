import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "terminal",
  fills: [apps.entry({
    id: "terminal",
    kind: "shell",
    name: "Terminal",
    description: "A shell on this machine.",
    icon: { name: "app-terminal", url: "", file: "", text: "", ink: false },
    color: "#0b0e14",
    categories: ["Development"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 1000, height: 640, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 4,
  })],
});
