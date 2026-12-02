import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Args } from "../host/service.ts";
import { powerService } from "../src/power.ts";

describe("power service", () => {
  it("exposes the battery method and reads the folder it is given", async () => {
    const root = mkdtempSync(join(tmpdir(), "carlos-power-"));
    try {
      const base = join(root, "battery");
      mkdirSync(base);
      writeFileSync(join(base, "type"), "Battery\n");
      writeFileSync(join(base, "capacity"), "72\n");
      writeFileSync(join(base, "status"), "Charging\n");
      const service = powerService(root);
      assert.equal(service.name, "power");
      assert.deepEqual(service.methods.map((entry) => entry.name), ["battery"]);
      assert.deepEqual(await service.methods[0]?.invoke(new Args([])), { present: true, level: 72, charging: "yes" });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
