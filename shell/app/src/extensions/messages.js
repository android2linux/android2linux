import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "messages",
  fills: [apps.entry({
    id: "messages",
    kind: "shell",
    name: "Messages",
    description: "Text from your phone's number.",
    icon: { name: "app-messages", url: "", file: "", text: "", ink: false },
    color: "#00aba9",
    categories: ["Messaging"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 1080, height: 760, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 5,
  })],
});
