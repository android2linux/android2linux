import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Args } from "../host/service.ts";
import { battery, powerService } from "../src/power.ts";

/** A power_supply folder: each supply a name and its files. @param supplies */
const folder = (supplies: Record<string, Record<string, string>>): string => {
  const root = mkdtempSync(join(tmpdir(), "carlos-power-"));
  for (const [name, files] of Object.entries(supplies)) {
    mkdirSync(join(root, name));
    for (const [file, text] of Object.entries(files)) writeFileSync(join(root, name, file), text + "\n");
  }
  return root;
};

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

  it("counts an online charger as charging when the battery cannot tell, and an offline one as not", () => {
    const unknown = { type: "Battery", capacity: "64", status: "Unknown" };
    const cases: [Record<string, Record<string, string>>, string][] = [
      [{ battery: unknown, usb: { type: "USB", online: "1" } }, "yes"],
      [{ battery: unknown, usb: { type: "USB", online: "0" } }, "no"],
      [{ battery: unknown }, "unknown"],
      [{ battery: { ...unknown, status: "Discharging" }, usb: { type: "USB", online: "1" } }, "no"],
    ];
    for (const [supplies, charging] of cases) {
      const root = folder(supplies);
      try {
        assert.equal(battery(root).charging, charging, JSON.stringify(supplies));
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  });
});
