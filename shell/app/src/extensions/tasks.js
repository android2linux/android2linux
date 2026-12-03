import { defineExtension } from "@lightstart/app";
import { apps } from "../slots.js";

export default defineExtension({
  name: "tasks",
  fills: [apps.entry({
    id: "tasks",
    kind: "shell",
    name: "Tasks",
    description: "Your tasks, projects and daily duties.",
    icon: { name: "app-tasks", url: "", file: "", text: "", ink: false },
    color: "#a20025",
    categories: ["Productivity"],
    layouts: ["phone", "desktop"],
    entry: "",
    window: { width: 1400, height: 940, bare: false },
    adapter: null,
    uses: [],
    version: "",
    lock: null,
    home: null,
    source: "shell",
    tested: [],
    order: 7,
  })],
});
