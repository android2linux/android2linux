import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { readJson, writeJson } from "../host/json-file.ts";

const withFolder = (run: (folder: string) => void): void => {
  const folder = mkdtempSync(join(tmpdir(), "carlos-json-file-"));
  try {
    run(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

describe("host json file", () => {
  it("writes atomically and leaves no temporary file", () => {
    withFolder((folder) => {
      const file = join(folder, "nested", "store.json");
      writeJson(file, { hello: "world" });
      assert.deepEqual(readJson(file), { hello: "world" });
      assert.deepEqual(readdirSync(join(folder, "nested")), ["store.json"]);
    });
  });

  it("applies the requested mode", () => {
    withFolder((folder) => {
      const file = join(folder, "secret.json");
      writeJson(file, { pin: "1234" }, 0o600);
      assert.equal(statSync(file).mode & 0o777, 0o600);
    });
  });

  it("reads missing, unreadable and invalid files as null", () => {
    withFolder((folder) => {
      assert.equal(readJson(join(folder, "missing.json")), null);
      const file = join(folder, "broken.json");
      writeFileSync(file, "{ not json");
      assert.equal(readJson(file), null);
    });
  });
});
