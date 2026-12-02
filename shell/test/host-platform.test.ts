import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { readPlatform } from "../host/platform.ts";

const withFolder = (run: (folder: string) => void): void => {
  const folder = mkdtempSync(join(tmpdir(), "carlos-platform-"));
  try {
    run(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

const existing = (paths: string[], extraFolder: string) => {
  const known: string[] = [...paths, extraFolder];
  return (path: string): boolean => known.includes(path);
};

describe("host platform", () => {
  it("reads a systemd image with networkd", () => {
    withFolder((folder) => {
      const platform = readPlatform({
        path: "/usr/bin:/bin",
        requestsDir: folder,
        exists: existing(["/run/systemd/system", "/run/systemd/netif", "/usr/bin/networkctl", "/usr/bin/loginctl"], folder),
      });
      assert.equal(platform.init, "systemd");
      assert.equal(platform.logind, "systemd");
      assert.equal(platform.network, "networkd");
      assert.equal(platform.audio, "none");
      assert.equal(platform.modem, false);
      assert.equal(platform.rootRunner, true);
      assert.equal(platform.has("networkctl"), true);
      assert.equal(platform.has("nmcli"), false);
      assert.equal(
        platform.describe(),
        "platform: init systemd, logind systemd, network networkd, audio none, modem no, root runner yes",
      );
    });
  });

  it("takes postmarketOS's elogind, which keeps no /run/elogind, from loginctl", () => {
    withFolder((folder) => {
      const platform = readPlatform({ path: "/usr/bin:/bin:/sbin", requestsDir: folder, exists: existing(["/run/openrc", "/usr/bin/loginctl"], folder) });
      assert.equal(platform.init, "openrc");
      assert.equal(platform.logind, "elogind");
    });
  });

  it("reads an OpenRC phone with NetworkManager, PipeWire and a modem", () => {
    withFolder((folder) => {
      const platform = readPlatform({
        path: "/usr/bin:/bin:/sbin",
        requestsDir: folder,
        exists: existing(
          [
            "/run/openrc",
            "/run/NetworkManager",
            "/run/elogind",
            "/usr/bin/nmcli",
            "/usr/bin/wpctl",
            "/usr/bin/mmcli",
          ],
          folder,
        ),
      });
      assert.equal(platform.init, "openrc");
      assert.equal(platform.logind, "elogind");
      assert.equal(platform.network, "networkmanager");
      assert.equal(platform.audio, "pipewire");
      assert.equal(platform.modem, true);
      assert.equal(platform.rootRunner, true);
      assert.equal(platform.has("nmcli"), true);
      assert.equal(platform.has("mmcli"), true);
    });
  });
});
