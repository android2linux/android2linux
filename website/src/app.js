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
    phone: { choices: ["glass", "palette"], default: "glass", description: "The live phone's look: Dark glass over a photo, or the site's palette" },
  },
});
