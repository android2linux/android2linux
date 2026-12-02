import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Args } from "../host/service.ts";
import { Security, securityService, validPin } from "../src/security.ts";

const withSecurity = (run: (root: string, security: Security) => void): void => {
  const root = mkdtempSync(join(tmpdir(), "carlos-security-"));
  try {
    run(root, new Security({
      requestsDir: join(root, "requests"),
      stateFile: join(root, "security.json"),
      recoveryFile: join(root, "recovery-key"),
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

describe("security", () => {
  it("knows nothing is on before the runner's first report", () => {
    withSecurity((_root, security) => {
      assert.deepEqual(security.status(), { encrypted: false, unlock: "none", recoveryKey: false, state: "idle", message: "" });
    });
  });

  it("reads the runner's report, and narrows what it does not know", () => {
    withSecurity((root, security) => {
      writeFileSync(join(root, "security.json"), JSON.stringify({ encrypted: true, unlock: "tpm+pin", recoveryKey: true, state: "idle", message: "" }));
      assert.deepEqual(security.status(), { encrypted: true, unlock: "tpm+pin", recoveryKey: true, state: "idle", message: "" });
      writeFileSync(join(root, "security.json"), JSON.stringify({ encrypted: "yes", unlock: "fido2", state: "odd" }));
      assert.deepEqual(security.status(), { encrypted: false, unlock: "none", recoveryKey: false, state: "idle", message: "" });
    });
  });

  it("leaves a PIN request whole, readable only by its owner, and nothing half written", () => {
    withSecurity((root, security) => {
      const answer = security.setPin("123456", "4321");
      assert.equal(answer.state, "working");
      const path = join(root, "requests", "set-pin");
      assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), { pin: "123456", current: "4321" });
      assert.equal(statSync(path).mode & 0o777, 0o600);
      assert.deepEqual(readdirSync(join(root, "requests")), ["set-pin"]);
      assert.equal(readdirSync(root).filter((name) => name.startsWith(".request-")).length, 0);
    });
  });

  it("refuses a PIN that is not 4 to 32 digits, and takes an empty one as none", () => {
    assert.equal(validPin(""), true);
    assert.equal(validPin("1234"), true);
    assert.equal(validPin("123"), false);
    assert.equal(validPin("12a4"), false);
    assert.equal(validPin("1".repeat(33)), false);
    withSecurity((root, security) => {
      assert.throws(() => security.setPin("12", ""), /4 to 32 digits/);
      assert.equal(existsSync(join(root, "requests", "set-pin")), false);
    });
  });

  it("gives a recovery key once", () => {
    withSecurity((root, security) => {
      security.createRecoveryKey("");
      assert.deepEqual(JSON.parse(readFileSync(join(root, "requests", "recovery-key"), "utf8")), { current: "" });
      writeFileSync(join(root, "recovery-key"), "cbdefghi-jklnrtuv-cbdefghi-jklnrtuv-cbdefghi-jklnrtuv-cbdefghi-jklnrtuv\n");
      assert.equal(security.takeRecoveryKey(), "cbdefghi-jklnrtuv-cbdefghi-jklnrtuv-cbdefghi-jklnrtuv-cbdefghi-jklnrtuv");
      assert.equal(security.takeRecoveryKey(), "");
    });
  });

  it("asks for a powerwash", () => {
    withSecurity((root, security) => {
      assert.equal(security.powerwash(), true);
      assert.equal(existsSync(join(root, "requests", "powerwash")), true);
    });
  });

  it("exposes the security service and reaches the module through it", () => {
    withSecurity((root, security) => {
      const service = securityService(security);
      assert.equal(service.name, "security");
      assert.deepEqual(service.methods.map((entry) => entry.name), [
        "security",
        "setPin",
        "createRecoveryKey",
        "takeRecoveryKey",
        "powerwash",
      ]);
      const answer = service.methods[1]?.invoke(new Args(["123456", "4321"]));
      assert.equal(answer instanceof Promise, true);
      assert.equal(existsSync(join(root, "requests", "set-pin")), true);
    });
  });
});
