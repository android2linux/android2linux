import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "phone",
  fills: [apps.entry({
    id: "phone",
    kind: "shell",
    name: "Phone",
    description: "Call and keep your contacts.",
    icon: { name: "app-phone", url: "", file: "", text: "", ink: false },
    color: "#60a917",
    categories: ["Utility"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 460, height: 820, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 6,
  })],
});
