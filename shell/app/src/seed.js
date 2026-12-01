import { legacySettings } from "./lib/legacy.js";

const storage = typeof localStorage === "undefined" ? null : localStorage;

export default {
  setting: [{ id: "device", ...legacySettings(storage) }],
};
