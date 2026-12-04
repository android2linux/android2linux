import { defineApp } from "@lightstart/app";
import theme from "./theme.js";

export default defineApp({ name: "notes", host: "web", base: "/", scheme: "dark", theme });
