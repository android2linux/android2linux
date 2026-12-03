import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "files",
  fills: [apps.entry({
    id: "files",
    kind: "shell",
    name: "Files",
    description: "Browse the files on this machine.",
    icon: { name: "app-files", url: "", file: "", text: "", ink: false },
    color: "#f0a30a",
    categories: ["Utility"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 1500, height: 900, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 2,
  })],
});
