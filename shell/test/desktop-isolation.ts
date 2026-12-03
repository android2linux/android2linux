/**
 * Imported first by every test that starts Chromium: its app installs (the shell as an IWA)
 * write a shortcut to the desktop and the applications menu, so the XDG folders Chromium inherits
 * point into one throwaway folder for the run, and the person's desktop never collects them.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "carlos-test-xdg-"));
const desktop = join(root, "Desktop");
mkdirSync(join(root, "config"), { recursive: true });
mkdirSync(desktop, { recursive: true });
writeFileSync(join(root, "config", "user-dirs.dirs"), `XDG_DESKTOP_DIR="${desktop}"\n`);
process.env["XDG_CONFIG_HOME"] = join(root, "config");
process.env["XDG_DATA_HOME"] = join(root, "data");
process.env["XDG_DESKTOP_DIR"] = desktop;
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
