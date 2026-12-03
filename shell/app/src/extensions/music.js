import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "music",
  fills: [apps.entry({
    id: "music",
    kind: "shell",
    name: "Music",
    description: "Play the music on this machine.",
    icon: { name: "app-music", url: "", file: "", text: "", ink: false },
    color: "#d80073",
    categories: ["Music"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 1060, height: 760, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 10,
  })],
});
