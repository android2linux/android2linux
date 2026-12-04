import "./dev-carlos.js";
import { defineApp } from "@lightstart/app";
import { lightThemeOf } from "@carlos/host";
import { COBALT } from "./controllers/lock.js";

export default defineApp({ name: "lock-mustache", host: "web", base: "/", scheme: "dark", root: "lock-root", theme: lightThemeOf(COBALT) });
