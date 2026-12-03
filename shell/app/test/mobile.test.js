import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { apnFormError, apnSummary, mobileAdvice, mobileCaption } from "../src/lib/mobile.js";

/** @import { MobileData } from "../../contract.ts" */

/**
 * @param {Partial<MobileData>} changes
 * @returns {MobileData}
 */
const mobile = (changes) => ({
  present: true,
  on: true,
  problem: "",
  carrier: { name: "Claro BR", code: "72405" },
  apn: { mode: "auto", name: "claro.com.br", username: "claro", hasPassword: true, ipType: "" },
  ...changes,
});

describe("mobile data's words", () => {
  it("names the carrier when nothing is wrong, and the problem when something is", () => {
    assert.equal(mobileCaption(mobile({})), "Claro BR");
    assert.equal(mobileCaption(mobile({ problem: "no-apn" })), "Needs an access point");
    assert.equal(mobileCaption(mobile({ problem: "throttled" })), "Waiting to retry");
    assert.equal(mobileCaption(mobile({ carrier: { name: "", code: "" }, on: false })), "Off");
  });

  it("says what to do about each problem, and nothing when there is none", () => {
    assert.equal(mobileAdvice(mobile({})), "");
    assert.match(mobileAdvice(mobile({ problem: "no-apn" })), /Claro BR's access point/);
    assert.match(mobileAdvice(mobile({ problem: "choose-apn", carrier: { name: "", code: "" } })), /your carrier's network/);
    for (const problem of /** @type {const} */ (["no-sim", "sim-locked", "throttled", "failed"])) assert.ok(mobileAdvice(mobile({ problem })).length > 0);
  });

  it("sums the access point up as automatic or the person's", () => {
    assert.equal(apnSummary(mobile({}).apn), "Automatic · claro.com.br");
    assert.equal(apnSummary({ mode: "manual", name: "zap.vivo.com.br", username: "", hasPassword: false, ipType: "ipv4" }), "zap.vivo.com.br");
    assert.equal(apnSummary({ mode: "auto", name: "", username: "", hasPassword: false, ipType: "" }), "Automatic · none");
  });

  it("checks a typed access point", () => {
    assert.equal(apnFormError({ apn: " internet ", username: "" }), "");
    assert.match(apnFormError({ apn: "", username: "" }), /Type/);
    assert.match(apnFormError({ apn: "two words", username: "" }), /no spaces/);
    assert.match(apnFormError({ apn: "ok", username: "a b" }), /username/);
  });
});
