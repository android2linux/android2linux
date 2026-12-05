import { defineApp } from "@lightstart/app";
import { lightThemeOf, themeOf } from "@carlos/ui/theme/theme.js";

export default defineApp({
  name: "notes",
  host: "web",
  base: "/",
  scheme: "dark",
  theme: lightThemeOf(themeOf("night", { accent: "#f0a30a" })),
});
