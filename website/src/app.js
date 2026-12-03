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
    phone: { choices: ["mustache", "palette"], default: "mustache", description: "The live phone's look: Mustache, the lock and the home in the splash's cobalt and cream, or the site's palette" },
  },
});
