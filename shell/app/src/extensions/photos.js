import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "photos",
  fills: [apps.entry({
    id: "photos",
    kind: "shell",
    name: "Photos",
    description: "The photos on this machine.",
    icon: { name: "app-photos", url: "", file: "", text: "", ink: false },
    color: "#008a00",
    categories: ["Photo"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 520, height: 820, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 9,
  })],
});
