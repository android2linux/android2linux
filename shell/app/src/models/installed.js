/**
 * @file The `installed` model, defined once in `@carlos/models` (the backend keeps its rows).
 */
import installed from "@carlos/models/installed.ts";

/**
 * An installed app: its record (shell/contract.ts `App`, every field kept) and what it was allowed.
 * Adding one installs it, editing it changes what it may do, removing it uninstalls it.
 * @typedef {import("@carlos/models/installed.ts").InstalledRow & import("../../../contract.ts").Installed} InstalledRow
 */

export default installed;
