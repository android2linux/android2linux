import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "store",
  fills: [apps.entry({
    id: "store",
    kind: "shell",
    name: "Store",
    description: "Find and install apps and sites.",
    icon: { name: "app-store", url: "", file: "", text: "", ink: false },
    color: "#1ba1e2",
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
    order: 11,
  })],
});
