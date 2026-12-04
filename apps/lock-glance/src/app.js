import "./dev-carlos.js";
import { defineApp } from "@lightstart/app";
import { lightThemeOf } from "@carlos/host";
import { WALLPAPER } from "./controllers/lock.js";

export default defineApp({ name: "lock-glance", host: "web", base: "/", scheme: "dark", root: "lock-root", theme: lightThemeOf(WALLPAPER) });
