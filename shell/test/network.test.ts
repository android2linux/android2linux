import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Args } from "../host/service.ts";
import { RunResult } from "../host/run.ts";
import { Network, networkService, splitTerse, type Run } from "../src/network.ts";

const result = (stdout: string, status = 0, stderr = ""): RunResult => new RunResult(status, stdout, stderr, false);

describe("nmcli's terse output", () => {
  it("splits on unescaped colons and keeps those inside a field", () => {
    assert.deepEqual(splitTerse("Home\\:5G:72:WPA2"), ["Home:5G", "72", "WPA2"]);
    assert.deepEqual(splitTerse("C\\:\\\\afe:40:"), ["C:\\afe", "40", ""]);
  });
});

describe("network", () => {
  it("lists networks with escaped colons, merges duplicates and puts the active one first", async () => {
    const calls: string[][] = [];
    const run: Run = (command, args) => {
      calls.push(args);
      if (command !== "nmcli") return Promise.resolve(result("", 1, "unexpected command"));
      if (args[0] === "-t" && args[2] === "WIFI") return Promise.resolve(result("enabled\n"));
      if (args[0] === "-t" && args[2] === "NAME,TYPE") return Promise.resolve(result("Home\\:5G:802-11-wireless\nOffice:802-11-wireless\n"));
      if (args[0] === "-t" && args[2] === "IN-USE,SSID,SIGNAL,SECURITY") {
        return Promise.resolve(result([
          ":Home\\:5G:28:",
          "*:Home\\:5G:74:WPA2",
          ":Cafe Wi-Fi:52:WPA2",
          ":Office:61:WPA2",
          "::91:WPA2",
        ].join("\n")));
      }
      return Promise.resolve(result("", 1, "unexpected arguments"));
    };
    const network = new Network({ run });
    const wifi = await network.wifiNetworks();
    assert.equal(wifi.present, true);
    assert.equal(wifi.on, true);
    assert.deepEqual(wifi.networks.map((entry) => entry.ssid), ["Home:5G", "Office", "Cafe Wi-Fi"]);
    const home = wifi.networks[0];
    assert.equal(home?.signal, 74, "the duplicate keeps the strongest signal");
    assert.equal(home?.active, true);
    assert.equal(home?.secure, true);
    assert.equal(home?.known, true);
    assert.equal(wifi.networks[1]?.known, true);
    assert.equal(wifi.networks[2]?.known, false);
    assert.ok(calls.some((args) => args.includes("--rescan")), "the list is rescanned");
  });

  it("never puts a password on nmcli's command line, only on its stdin", async () => {
    const calls: { args: string[]; input: string }[] = [];
    const run: Run = (command, args, options) => {
      calls.push({ args, input: options?.stdin ?? "" });
      if (command !== "nmcli") return Promise.resolve(result("", 1, "unexpected command"));
      if (args[0] === "-t" && args[2] === "SSID,SECURITY") return Promise.resolve(result("Cafe Wi-Fi:WPA2\n"));
      if (args[0] === "-t" && args[2] === "NAME,TYPE") return Promise.resolve(result(""));
      if (args[0] === "--ask") return Promise.resolve(result("Connection successfully activated\n"));
      return Promise.resolve(result("", 1, "unexpected arguments"));
    };
    const network = new Network({ run });
    const joined = await network.joinWifi("Cafe Wi-Fi", "hunter2");
    assert.deepEqual(joined, { ok: true, error: "" });
    const connect = calls.find((call) => call.args.includes("connect"));
    assert.ok(connect !== undefined);
    assert.deepEqual(connect?.args, ["--ask", "dev", "wifi", "connect", "Cafe Wi-Fi"]);
    assert.equal(connect?.input, "hunter2\n");
    for (const call of calls) {
      assert.equal(call.args.includes("hunter2"), false, "the password is not an argument");
      assert.equal(call.args.join(" ").includes("hunter2"), false, "the password is not in any argument");
    }
  });

  it("joins a known or open network without asking for a password", async () => {
    const calls: string[][] = [];
    const run: Run = (command, args) => {
      calls.push(args);
      if (command !== "nmcli") return Promise.resolve(result("", 1));
      if (args[0] === "-t" && args[2] === "SSID,SECURITY") {
        return Promise.resolve(result("Home\\:5G:WPA2\nCafe Wi-Fi:\n"));
      }
      if (args[0] === "-t" && args[2] === "NAME,TYPE") return Promise.resolve(result("Home\\:5G:802-11-wireless\n"));
      if (args[0] === "dev" && args[1] === "wifi" && args[2] === "connect") return Promise.resolve(result("ok\n"));
      return Promise.resolve(result("", 1));
    };
    const network = new Network({ run });
    assert.deepEqual(await network.joinWifi("Home:5G", ""), { ok: true, error: "" });
    assert.ok(calls.some((args) => args[0] === "dev" && args.includes("Home:5G")));
    assert.equal(calls.some((args) => args.includes("--ask")), false, "a saved network's password is left to the system");
    calls.length = 0;
    assert.deepEqual(await network.joinWifi("Cafe Wi-Fi", ""), { ok: true, error: "" });
    assert.ok(calls.some((args) => args[0] === "dev" && args.includes("Cafe Wi-Fi")));
  });

  it("says why a join failed in plain words", async () => {
    const run: Run = (command, args) => {
      if (command !== "nmcli") return Promise.resolve(result("", 1));
      if (args[0] === "-t" && args[2] === "SSID,SECURITY") return Promise.resolve(result("Cafe Wi-Fi:WPA2\n"));
      if (args[0] === "-t" && args[2] === "NAME,TYPE") return Promise.resolve(result(""));
      if (args[0] === "--ask") return Promise.resolve(result("", 1, "Error: 802-11-wireless-security.psk: property is missing.\n"));
      return Promise.resolve(result("", 1));
    };
    const network = new Network({ run });
    assert.deepEqual(await network.joinWifi("Cafe Wi-Fi", "wrong"), { ok: false, error: "Wrong password" });
    const missing: Run = (command, args) => {
      if (command !== "nmcli") return Promise.resolve(result("", 1));
      if (args[0] === "-t") return Promise.resolve(result(""));
      return Promise.resolve(result("", 1));
    };
    assert.deepEqual(await new Network({ run: missing }).joinWifi("Nowhere", ""), { ok: false, error: "Network not found" });
  });

  it("brings mobile data up and down through its gsm connection", async () => {
    let active = true;
    const calls: string[][] = [];
    const run: Run = (command, args) => {
      calls.push(args);
      if (command !== "nmcli") return Promise.resolve(result("", 1));
      if (args[0] === "radio" && args[1] === "wwan") return Promise.resolve(result("enabled\n"));
      if (args[0] === "-t" && args[2] === "NAME,TYPE,ACTIVE") {
        return Promise.resolve(result("Mobile:gsm:" + (active ? "yes" : "no") + "\nHome:802-11-wireless:no\n"));
      }
      if (args[0] === "con" && args[1] === "down" && args[3] === "Mobile") {
        active = false;
        return Promise.resolve(result(""));
      }
      if (args[0] === "con" && args[1] === "up" && args[3] === "Mobile") {
        active = true;
        return Promise.resolve(result(""));
      }
      return Promise.resolve(result("", 1));
    };
    const network = new Network({ run });
    assert.deepEqual(await network.mobileData(), { present: true, on: true });
    assert.deepEqual(await network.setMobileData(false), { present: true, on: false });
    assert.ok(calls.some((args) => args.join(" ") === "con down id Mobile"));
    assert.deepEqual(await network.setMobileData(true), { present: true, on: true });
    assert.ok(calls.some((args) => args.join(" ") === "con up id Mobile"));
  });

  it("turns every radio off for airplane mode", async () => {
    let off = false;
    const calls: string[][] = [];
    const run: Run = (command, args) => {
      calls.push(args);
      if (command !== "nmcli") return Promise.resolve(result("", 1));
      if (args[0] === "radio" && args[1] === "all") {
        off = args[2] === "off";
        return Promise.resolve(result(""));
      }
      if (args[0] === "-t" && args[2] === "WIFI,WWAN") return Promise.resolve(result(off ? "disabled:disabled\n" : "enabled:enabled\n"));
      return Promise.resolve(result("", 1));
    };
    const network = new Network({ run });
    assert.deepEqual(await network.airplane(), { present: true, on: false });
    assert.deepEqual(await network.setAirplane(true), { present: true, on: true });
    assert.ok(calls.some((args) => args.join(" ") === "radio all off"));
  });

  it("answers absent when nmcli is missing", async () => {
    const run: Run = () => Promise.resolve(result("", 1, "spawn nmcli ENOENT"));
    const network = new Network({ run });
    assert.deepEqual(await network.wifiNetworks(), { present: false, on: false, networks: [] });
    assert.deepEqual(await network.mobileData(), { present: false, on: false });
    assert.deepEqual(await network.airplane(), { present: false, on: false });
  });

  it("exposes the network service and reaches the module through it", async () => {
    const run: Run = (command, args) => {
      if (command !== "nmcli") return Promise.resolve(result("", 1));
      if (args[0] === "-t" && args[2] === "SSID,SECURITY") return Promise.resolve(result("Cafe Wi-Fi:WPA2\n"));
      if (args[0] === "-t" && args[2] === "NAME,TYPE") return Promise.resolve(result(""));
      if (args[0] === "--ask") return Promise.resolve(result(""));
      return Promise.resolve(result("", 1));
    };
    const service = networkService(new Network({ run }));
    assert.equal(service.name, "network");
    assert.deepEqual(service.methods.map((entry) => entry.name), [
      "wifiNetworks",
      "joinWifi",
      "mobileData",
      "setMobileData",
      "airplane",
      "setAirplane",
    ]);
    assert.deepEqual(await service.methods[1]?.invoke(new Args(["Cafe Wi-Fi", "hunter2"])), { ok: true, error: "" });
  });
});
