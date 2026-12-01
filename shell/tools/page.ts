/**
 * @file The one place the tools name the shell page: `CARLOS_WEB` when set, else the newest build
 * under shell/app/.deployed/builds. A tool that runs before a build exists gets an error telling it
 * how to make one.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const shell = join(here, "..");

/** @returns {string} the folder the page is served from */
export const pageDir = (): string => {
  const chosen = process.env.CARLOS_WEB;
  if (chosen !== undefined && chosen.length > 0) return chosen;
  const builds = join(shell, "app", ".deployed", "builds");
  let names: string[] = [];
  try {
    names = readdirSync(builds);
  } catch {
    names = [];
  }
  const latest = names.sort().at(-1);
  if (latest === undefined) {
    throw new Error("no page build: run shell/app/build.sh DIR or `npx light build` in shell/app");
  }
  return join(builds, latest);
};
