import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { latestBuild, openBuilt } from "@lightstart/app/web/test";

const project = fileURLToPath(new URL("..", import.meta.url));
const cli = createRequire(import.meta.url).resolve("@lightstart/cli/bin/light.js");
const paths = ["/"];

let buildDir = "";

before(async () => {
  const built = spawnSync(process.execPath, ["--no-warnings", cli, "build"], { cwd: project, encoding: "utf8" });
  assert.equal(built.status, 0, built.stderr || built.stdout);
  buildDir = await latestBuild(project);
});

describe("the built app", () => {
  for (const path of paths)
    it(`opens ${path} without an error`, async () => {
      const page = await openBuilt(buildDir, path);
      try {
        assert.deepEqual(page.errors.filter((error) => !error.startsWith("Failed to load resource")), []);
        assert.deepEqual(page.failed, []);
        assert.equal(await page.evaluate(() => document.querySelector("carlos-root") !== null), true);
      } finally {
        await page.close();
      }
    });
});
