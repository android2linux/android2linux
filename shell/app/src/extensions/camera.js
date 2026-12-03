import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "camera",
  fills: [apps.entry({
    id: "camera",
    kind: "shell",
    name: "Camera",
    description: "Take a photo.",
    icon: { name: "app-camera", url: "", file: "", text: "", ink: false },
    color: "#fa6800",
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
    order: 8,
  })],
});
