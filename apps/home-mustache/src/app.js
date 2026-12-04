import "./dev-carlos.js";
import { defineApp } from "@lightstart/app";
import { lightThemeOf } from "@carlos/host";
import { COBALT } from "./controllers/home.js";

export default defineApp({ name: "home-mustache", host: "web", base: "/", scheme: "dark", root: "home-root", theme: lightThemeOf(COBALT) });
