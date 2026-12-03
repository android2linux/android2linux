import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Args } from "../host/service.ts";
import { RunResult } from "../host/run.ts";
import { Network, networkService, splitTerse, type Run } from "../src/network.ts";

const result = (stdout: string, status = 0, stderr = ""): RunResult => new RunResult(status, stdout, stderr, false);

const providers = `<serviceproviders format="2.0">
  <country code="br">
    <provider>
      <name>Claro</name>
      <gsm>
        <network-id mcc="724" mnc="05"/>
        <apn value="claro.com.br">
          <usage type="internet"/>
          <username>claro</username>
          <password>s3cret</password>
        </apn>
      </gsm>
    </provider>
  </country>
</serviceproviders>`;

const sharedProviders = `<serviceproviders format="2.0">
  <country code="br">
    <provider>
      <name>Claro</name>
      <gsm><network-id mcc="724" mnc="05"/><apn value="claro.com.br"><usage type="internet"/></apn></gsm>
    </provider>
    <provider>
      <name>Webbing</name>
      <gsm><network-id mcc="724" mnc="05"/><apn value="wbdata"><usage type="internet"/></apn></gsm>
    </provider>
    <provider>
      <name>Vivo</name>
      <gsm><network-id mcc="724" mnc="06"/><apn value="zap.vivo.com.br"><usage type="internet"/></apn></gsm>
    </provider>
  </country>
</serviceproviders>`;

const makeFiles = (initial: Record<string, string> = {}): {
  readFile: (path: string) => string;
  writeFile: (path: string, text: string) => void;
  files: Map<string, string>;
} => {
  const files = new Map<string, string>(Object.entries(initial));
  return {
    readFile: (path) => files.get(path) ?? "",
    writeFile: (path, text) => {
      files.set(path, text);
    },
    files,
  };
};

interface FakeOptions {
  active?: boolean;
  autoConfig?: string;
  autoconnect?: string;
  apn?: string;
  username?: string;
  hasPassword?: boolean;
  simCode?: string;
  simName?: string;
  gid1?: string;
  simPath?: string;
  unlock?: string;
  bearers?: string[];
  bearerError?: string;
  radio?: string;
}

const modemOutput = (sim: string, unlock: string, bearers: string[]): string => {
  const lines = [
    "modem.generic.unlock-required                   : " + (unlock.length > 0 ? unlock : "--"),
    "modem.generic.state                             : connected",
    "modem.generic.sim                               : " + (sim.length > 0 ? sim : "--"),
  ];
  bearers.forEach((path, index) => {
    lines.push("modem.generic.bearers.value[" + String(index) + "]              : " + path);
  });
  return lines.join("\n") + "\n";
};

const simOutput = (code: string, name: string, gid1: string): string =>
  [
    "sim.properties.operator-code     : " + (code.length > 0 ? code : "--"),
    "sim.properties.operator-name     : " + (name.length > 0 ? name : "--"),
    "sim.properties.gid1              : " + (gid1.length > 0 ? gid1 : "--"),
  ].join("\n") + "\n";

const fakeMobile = (options: FakeOptions = {}): {
  run: Run;
  calls: { args: string[]; input: string }[];
  fields: { apn: string; username: string; hasPassword: boolean; active: boolean };
} => {
  const calls: { args: string[]; input: string }[] = [];
  const fields = {
    apn: options.apn ?? "",
    username: options.username ?? "",
    hasPassword: options.hasPassword ?? false,
    active: options.active ?? false,
  };
  let autoConfig = options.autoConfig ?? "yes";
  let autoconnect = options.autoconnect ?? "yes";
  let ipv4 = "auto";
  let ipv6 = "auto";
  const simPath = options.simPath ?? "/org/freedesktop/ModemManager1/SIM/1";
  const run: Run = (command, args, runOptions) => {
    calls.push({ args, input: runOptions?.stdin ?? "" });
    if (command === "mmcli") {
      if (args[0] === "-m") return Promise.resolve(result(modemOutput(simPath, options.unlock ?? "", options.bearers ?? [])));
      if (args[0] === "-i") {
        return Promise.resolve(result(simOutput(options.simCode ?? "72405", options.simName ?? "Claro BR", options.gid1 ?? "")));
      }
      if (args[0] === "-b") return Promise.resolve(result("bearer.status.connection-error.name : " + (options.bearerError ?? "") + "\n"));
      return Promise.resolve(result("", 1));
    }
    if (command !== "nmcli") return Promise.resolve(result("", 1));
    if (args[0] === "radio" && args[1] === "wwan") return Promise.resolve(result((options.radio ?? "enabled") + "\n"));
    if (args[0] === "-t" && args[2] === "WWAN-HW") return Promise.resolve(result("enabled\n"));
    if (args[0] === "-t" && args[2] === "NAME,TYPE,ACTIVE") {
      return Promise.resolve(result("Mobile:gsm:" + (fields.active ? "yes" : "no") + "\n"));
    }
    if (args[0] === "-s" && args[1] === "-t" && (args[3] ?? "").startsWith("gsm.apn")) {
      return Promise.resolve(result([
        "gsm.apn:" + fields.apn,
        "gsm.username:" + fields.username,
        "gsm.password:" + (fields.hasPassword ? "claro" : ""),
        "gsm.auto-config:" + autoConfig,
        "connection.autoconnect:" + autoconnect,
        "ipv4.method:" + ipv4,
        "ipv6.method:" + ipv6,
      ].join("\n") + "\n"));
    }
    if (args[0] === "con" && args[1] === "modify") {
      for (let index = 4; index + 1 < args.length; index += 2) {
        const key = args[index];
        const value = args[index + 1] ?? "";
        if (key === "gsm.apn") fields.apn = value;
        else if (key === "gsm.username") fields.username = value;
        else if (key === "gsm.auto-config") autoConfig = value;
        else if (key === "gsm.password") fields.hasPassword = value.length > 0;
        else if (key === "ipv4.method") ipv4 = value;
        else if (key === "ipv6.method") ipv6 = value;
      }
      return Promise.resolve(result(""));
    }
    if (args[0] === "con" && args[1] === "edit") {
      if (/set gsm\.password .+/.test(runOptions?.stdin ?? "")) fields.hasPassword = true;
      return Promise.resolve(result(""));
    }
    if (args[0] === "con" && (args[1] === "up" || args[1] === "down")) {
      fields.active = args[1] === "up";
      return Promise.resolve(result(""));
    }
    return Promise.resolve(result("", 1));
  };
  return { run, calls, fields };
};

const build = (options: FakeOptions = {}, initialFiles: Record<string, string> = {}): {
  network: Network;
  calls: { args: string[]; input: string }[];
  fields: { apn: string; username: string; hasPassword: boolean; active: boolean };
  files: Map<string, string>;
} => {
  const fake = fakeMobile(options);
  const file = makeFiles({ "/providers.xml": providers, ...initialFiles });
  const network = new Network({
    run: fake.run,
    readFile: file.readFile,
    writeFile: file.writeFile,
    stateFile: "/state.json",
    providersFile: "/providers.xml",
  });
  return { network, calls: fake.calls, fields: fake.fields, files: file.files };
};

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

  it("resolves the APN from the SIM's home carrier and writes it, with the password on stdin", async () => {
    const test = build();
    const data = await test.network.mobileData();
    assert.equal(data.present, true);
    assert.equal(data.on, false);
    assert.deepEqual(data.carrier, { name: "Claro BR", code: "72405" });
    assert.deepEqual(data.apn, { mode: "auto", name: "claro.com.br", username: "claro", hasPassword: true, ipType: "" });
    const modify = test.calls.find((call) => call.args[0] === "con" && call.args[1] === "modify");
    assert.deepEqual(modify?.args, [
      "con",
      "modify",
      "id",
      "Mobile",
      "gsm.auto-config",
      "no",
      "gsm.apn",
      "claro.com.br",
      "gsm.username",
      "claro",
    ]);
    const edit = test.calls.find((call) => call.args[0] === "con" && call.args[1] === "edit");
    assert.equal(edit?.input, "set gsm.password s3cret\nsave persistent\nquit\n");
    for (const call of test.calls) {
      assert.equal(call.args.join(" ").includes("s3cret"), false, "the password is never an argument");
    }
    test.calls.length = 0;
    await test.network.mobileData();
    assert.equal(
      test.calls.some((call) => call.args[0] === "con" && call.args[1] === "modify"),
      false,
      "automatic resolution runs at most once per SIM code",
    );
  });

  it("tries data that is down once on the access point it found, and leaves working data alone", async () => {
    const down = build();
    await down.network.mobileData();
    assert.equal(down.calls.filter((call) => call.args.join(" ") === "con up id Mobile").length, 1);
    const up = build({ active: true });
    await up.network.mobileData();
    assert.equal(up.calls.some((call) => call.args[0] === "con" && call.args[1] === "up"), false);
    const off = build({}, { "/state.json": JSON.stringify({ mode: "auto", off: true }) });
    await off.network.mobileData();
    assert.equal(off.calls.some((call) => call.args[0] === "con" && call.args[1] === "up"), false, "data the person turned off stays off");
  });

  it("uses the SIM's home code even when the serving network differs", async () => {
    const test = build({ simCode: "72406", simName: "Vivo" }, { "/providers.xml": sharedProviders });
    const data = await test.network.mobileData();
    assert.deepEqual(data.carrier, { name: "Vivo", code: "72406" });
    const modify = test.calls.find((call) => call.args[0] === "con" && call.args[1] === "modify");
    assert.ok(modify?.args.includes("zap.vivo.com.br"));
    assert.equal(modify?.args.includes("claro.com.br"), false);
    const apns = await test.network.mobileApns();
    assert.deepEqual(apns.carrier, { name: "Vivo", code: "72406" });
    assert.deepEqual(apns.entries.map((entry) => entry.apn), ["zap.vivo.com.br"]);
  });

  it("says no-sim when the modem has no SIM", async () => {
    const test = build({ simPath: "--" });
    const data = await test.network.mobileData();
    assert.equal(data.problem, "no-sim");
    assert.deepEqual(data.carrier, { name: "", code: "" });
  });

  it("says sim-locked for a PIN or PUK, but not for PIN2", async () => {
    assert.equal((await build({ unlock: "sim-pin" }).network.mobileData()).problem, "sim-locked");
    assert.equal((await build({ unlock: "sim-puk" }).network.mobileData()).problem, "sim-locked");
    assert.notEqual((await build({ unlock: "sim-pin2" }).network.mobileData()).problem, "sim-locked");
  });

  it("says no-apn when automatic mode finds no provider and no APN is set", async () => {
    const test = build({ simCode: "72499" });
    const data = await test.network.mobileData();
    assert.equal(data.problem, "no-apn");
    assert.equal(data.apn.name, "");
  });

  it("says choose-apn when several providers share the SIM's code and nothing tells them apart", async () => {
    const test = build({ simName: "" }, { "/providers.xml": sharedProviders });
    const data = await test.network.mobileData();
    assert.equal(data.problem, "choose-apn");
  });

  it("says throttled when the newest bearer failed with the modem's Throttled error", async () => {
    const test = build({
      bearers: ["/org/freedesktop/ModemManager1/Bearer/1"],
      bearerError: "Throttled: pdn-ipv4-call-throttled",
    });
    const data = await test.network.mobileData();
    assert.equal(data.problem, "throttled");
    assert.ok(test.calls.some((call) => call.args[0] === "-b" && call.args[1] === "/org/freedesktop/ModemManager1/Bearer/1"));
  });

  it("says failed when the connection should come up but is not, and nothing else is wrong", async () => {
    const test = build();
    assert.equal((await test.network.mobileData()).problem, "failed");
  });

  it("leaves the problem empty when data is off by choice", async () => {
    const test = build({ autoconnect: "no" });
    assert.equal((await test.network.mobileData()).problem, "");
    const radiosOff = build({ radio: "disabled" });
    assert.equal((await radiosOff.network.mobileData()).problem, "");
  });

  it("sets a manual APN, including its IP methods, and goes back to automatic", async () => {
    const test = build({ active: true });
    const manual = await test.network.setMobileApn({
      mode: "manual",
      apn: "manual.example",
      username: "person",
      password: "hunter2",
      ipType: "ipv4",
    });
    assert.equal(manual.apn.mode, "manual");
    assert.equal(manual.apn.name, "manual.example");
    assert.equal(manual.apn.username, "person");
    assert.equal(manual.apn.hasPassword, true);
    assert.equal(manual.apn.ipType, "ipv4");
    const modify = test.calls.find((call) => call.args[0] === "con" && call.args[1] === "modify");
    assert.ok(modify?.args.includes("manual.example"));
    assert.equal(modify?.args.includes("ipv4.method"), true);
    assert.equal(modify?.args.includes("ipv6.method"), true);
    assert.equal(modify?.args[modify.args.indexOf("ipv6.method") + 1], "disabled");
    assert.equal(test.calls.some((call) => call.args[0] === "con" && call.args[1] === "up"), true);
    for (const call of test.calls) assert.equal(call.args.join(" ").includes("hunter2"), false);
    assert.deepEqual(JSON.parse(test.files.get("/state.json") ?? ""), { mode: "manual", off: false });

    const automatic = await test.network.setMobileApn({ mode: "auto" });
    assert.equal(automatic.apn.mode, "auto");
    assert.equal(automatic.apn.name, "claro.com.br");
    assert.deepEqual(JSON.parse(test.files.get("/state.json") ?? ""), { mode: "auto", off: false });
  });

  it("brings mobile data up and down through its gsm connection", async () => {
    const test = build({ active: true });
    const up = await test.network.mobileData();
    assert.equal(up.on, true);
    const down = await test.network.setMobileData(false);
    assert.equal(down.on, false);
    assert.equal(down.problem, "", "data turned off by the person is no problem");
    assert.ok(test.calls.some((call) => call.args.join(" ") === "con down id Mobile"));
    const again = await test.network.setMobileData(true);
    assert.equal(again.on, true);
    assert.ok(test.calls.some((call) => call.args.join(" ") === "con up id Mobile"));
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
    const network = new Network({ run, readFile: () => "", writeFile: () => {} });
    assert.deepEqual(await network.wifiNetworks(), { present: false, on: false, networks: [] });
    assert.deepEqual(await network.mobileData(), {
      present: false,
      on: false,
      problem: "",
      carrier: { name: "", code: "" },
      apn: { mode: "auto", name: "", username: "", hasPassword: false, ipType: "" },
    });
    assert.deepEqual(await network.mobileApns(), { carrier: { name: "", code: "" }, entries: [] });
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
      "mobileApns",
      "setMobileApn",
      "airplane",
      "setAirplane",
    ]);
    assert.deepEqual(await service.methods[1]?.invoke(new Args(["Cafe Wi-Fi", "hunter2"])), { ok: true, error: "" });
    assert.throws(() => service.methods[5]?.invoke(new Args([{ mode: "nonsense" }])));
  });
});
