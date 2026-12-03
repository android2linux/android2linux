import { defineApp } from "@lightstart/app";

export default defineApp({
  name: "carlos-website",
  title: "carlOS · give your old Android a second life",
  host: "web",
  root: "site-root",
  url: "https://trycarlos.dev",
  prerender: true,
  utilities: true,
  scheme: "light",
  stores: { main: { adapter: "memory" } },
  args: {
    os: { default: "https://os.trycarlos.dev/", description: "Where the live phone's OS is served: the carlOS app's build" },
    theme: { choices: ["palette", "cobalt", "night", "day", "forest", "crimson", "graphite", "plum"], default: "graphite", description: "The live phone's theme: its colours" },
    layout: { choices: ["mustache", "metro"], default: "mustache", description: "The live phone's layout: Mustache (its lock and home) or Metro (the tiles)" },
  },
});
