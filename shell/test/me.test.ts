import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Me, meService } from "../src/me.ts";
import { Args } from "../host/service.ts";

const passwd = (gecos: string): (() => string) => () => `root:x:0:0:root:/root:/bin/sh\nalan:x:1000:1000:${gecos}:/home/alan:/bin/sh`;

const withHome = (run: (home: string) => void): void => {
  const home = mkdtempSync(join(tmpdir(), "carlos-me-"));
  try {
    run(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
};

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("me", () => {
  it("names the person from the first part of the GECOS field", () => {
    const me = new Me({ home: "/tmp", user: "alan", passwd: passwd("Alan Turing,Room 1,555") });
    assert.equal(me.name(), "Alan Turing");
  });

  it("falls back to the username, capitalised, when GECOS is empty", () => {
    const me = new Me({ home: "/tmp", user: "alan", passwd: passwd("") });
    assert.equal(me.name(), "Alan");
    const missing = new Me({ home: "/tmp", user: "alan", passwd: () => "" });
    assert.equal(missing.name(), "Alan");
  });

  it("reads ~/.face as a data URL when it is a JPEG", () => {
    withHome((home) => {
      writeFileSync(join(home, ".face"), JPEG);
      const me = new Me({ home, user: "alan", passwd: passwd("Alan") });
      assert.equal(me.picture(), "data:image/jpeg;base64," + JPEG.toString("base64"));
    });
  });

  it("reads ~/.face.icon as a PNG when ~/.face is missing", () => {
    withHome((home) => {
      writeFileSync(join(home, ".face.icon"), PNG);
      const me = new Me({ home, user: "alan", passwd: passwd("Alan") });
      assert.equal(me.picture(), "data:image/png;base64," + PNG.toString("base64"));
    });
  });

  it("has no picture when neither file exists", () => {
    withHome((home) => {
      const me = new Me({ home, user: "alan", passwd: passwd("Alan") });
      assert.equal(me.picture(), null);
    });
  });

  it("has no picture when it is larger than 2 MB", () => {
    withHome((home) => {
      const large = Buffer.alloc(2 * 1024 * 1024 + 1);
      JPEG.copy(large);
      writeFileSync(join(home, ".face"), large);
      const me = new Me({ home, user: "alan", passwd: passwd("Alan") });
      assert.equal(me.picture(), null);
    });
  });

  it("has no picture when the bytes are neither JPEG nor PNG, then tries the next file", () => {
    withHome((home) => {
      writeFileSync(join(home, ".face"), Buffer.from("hello"));
      writeFileSync(join(home, ".face.icon"), PNG);
      const me = new Me({ home, user: "alan", passwd: passwd("Alan") });
      assert.equal(me.picture(), "data:image/png;base64," + PNG.toString("base64"));
    });
  });

  it("saves the name and picture chosen in setup and prefers them afterwards", () => {
    withHome((home) => {
      const stateDir = join(home, ".local", "share", "carlos");
      writeFileSync(join(home, ".face"), JPEG);
      const me = new Me({ home, user: "alan", passwd: passwd("Alan Turing"), stateDir });
      const saved = me.setMe({ name: "Maya", picture: "data:image/png;base64," + PNG.toString("base64") });
      assert.deepEqual(saved, { name: "Maya", picture: "data:image/png;base64," + PNG.toString("base64") });
      const again = new Me({ home, user: "alan", passwd: passwd("Alan Turing"), stateDir });
      assert.equal(again.name(), "Maya", "the saved name is preferred over GECOS");
      assert.equal(again.picture(), "data:image/png;base64," + PNG.toString("base64"), "the saved picture is preferred over ~/.face");
      const file = JSON.parse(readFileSync(join(stateDir, "me.json"), "utf8")) as Record<string, unknown>;
      assert.equal(file["name"], "Maya");
      assert.equal(file["picture"], "data:image/png;base64," + PNG.toString("base64"));
    });
  });

  it("can save no picture and no name", () => {
    withHome((home) => {
      const me = new Me({ home, user: "alan", passwd: passwd("Alan"), stateDir: join(home, "state") });
      assert.deepEqual(me.setMe({ name: "", picture: null }), { name: "", picture: null });
      assert.equal(me.name(), "");
      assert.equal(me.picture(), null);
    });
  });

  it("exposes the me service", async () => {
    const home = mkdtempSync(join(tmpdir(), "carlos-me-service-"));
    try {
      const service = meService(new Me({ home, user: "alan", passwd: passwd("Alan") }));
      assert.equal(service.name, "me");
      assert.deepEqual(
        service.methods.map((entry) => entry.name),
        ["me", "setMe"],
      );
      const info = await service.methods[0]?.invoke(new Args([]));
      assert.deepEqual(info, { name: "Alan", picture: null });
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
