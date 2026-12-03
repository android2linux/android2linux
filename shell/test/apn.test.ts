import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { providersFor, resolveApn } from "../src/apn.ts";

const xml = `<?xml version="1.0" encoding="utf-8"?>
<serviceproviders format="2.0">
  <country code="br">
    <provider>
      <name>Claro</name>
      <gsm>
        <network-id mcc="724" mnc="05"/>
        <apn value="claro.com.br">
          <usage type="internet"/>
          <username>claro</username>
          <password>claro</password>
        </apn>
        <apn value="claro.mms">
          <usage type="mms"/>
          <name>Claro MMS</name>
        </apn>
      </gsm>
    </provider>
    <provider primary="false">
      <name>Webbing</name>
      <gsm>
        <network-id mcc="724" mnc="05"/>
        <gid1>536E617065</gid1>
        <gid1>0A0B</gid1>
        <apn value="wbdata">
          <usage type="internet"/>
        </apn>
      </gsm>
    </provider>
    <provider>
      <name>Vivo</name>
      <gsm>
        <network-id mcc="724" mnc="06"/>
        <apn value="zap.vivo.com.br">
          <usage type="internet"/>
          <username>vivo</username>
          <password>vivo</password>
        </apn>
      </gsm>
    </provider>
    <provider>
      <name>Mms only</name>
      <gsm>
        <network-id mcc="724" mnc="07"/>
        <apn value="mms.only">
          <usage type="mms"/>
        </apn>
      </gsm>
    </provider>
  </country>
</serviceproviders>`;

/**
 * @param {string} gid1
 * @param {string} [spn]
 * @param {string} [network]
 */
const sim = (gid1: string, spn = "", network = "") => ({ gid1, spn, network });

describe("the carrier database", () => {
  it("keeps every provider for a code, its gid1 values and its internet APNs only", () => {
    const providers = providersFor(xml, "72405");
    assert.deepEqual(providers.map((provider) => provider.name), ["Claro", "Webbing"]);
    assert.deepEqual(providers[0]?.gid1, []);
    assert.deepEqual(providers[0]?.apns, [
      { provider: "Claro", apn: "claro.com.br", username: "claro", password: "claro" },
    ]);
    assert.deepEqual(providers[1]?.gid1, ["536E617065", "0A0B"]);
    assert.deepEqual(providers[1]?.apns, [{ provider: "Webbing", apn: "wbdata", username: "", password: "" }]);
  });

  it("leaves out a provider whose APNs are not for the internet and answers none for a missing code", () => {
    assert.deepEqual(providersFor(xml, "72407"), [
      { name: "Mms only", primary: false, gid1: [], apns: [] },
    ]);
    assert.deepEqual(providersFor(xml, "99999"), []);
  });

  it("chooses one provider's first internet APN, and asks between several that differ", () => {
    const one = providersFor(xml, "72406");
    assert.deepEqual(resolveApn(one, sim("")), {
      kind: "apn",
      entry: { provider: "Vivo", apn: "zap.vivo.com.br", username: "vivo", password: "vivo" },
    });
    assert.deepEqual(resolveApn(providersFor(xml, "99999"), sim("")), { kind: "none" });
    assert.deepEqual(resolveApn(providersFor(xml, "72405"), sim("")), {
      kind: "apn",
      entry: { provider: "Claro", apn: "claro.com.br", username: "claro", password: "claro" },
    });
  });

  it("asks when two carriers that name no gid1 share a code", () => {
    const shared = xml.replace('<network-id mcc="724" mnc="06"/>', '<network-id mcc="724" mnc="05"/>');
    assert.deepEqual(resolveApn(providersFor(shared, "72405"), sim("")), { kind: "choose" });
  });

  it("uses the SIM's gid1 to tell apart providers that share a code, else the network's own", () => {
    const providers = providersFor(xml, "72405");
    assert.deepEqual(resolveApn(providers, sim("536e617065")), {
      kind: "apn",
      entry: { provider: "Webbing", apn: "wbdata", username: "", password: "" },
    });
    assert.deepEqual(resolveApn(providers, sim("0a0b")), {
      kind: "apn",
      entry: { provider: "Webbing", apn: "wbdata", username: "", password: "" },
    });
    assert.deepEqual(resolveApn(providers, sim("ffff")), {
      kind: "apn",
      entry: { provider: "Claro", apn: "claro.com.br", username: "claro", password: "claro" },
    });
  });

  it("keeps every provider when none of them declares a gid1", () => {
    const providers = providersFor(xml, "72406");
    assert.deepEqual(resolveApn(providers, sim("536E617065")), {
      kind: "apn",
      entry: { provider: "Vivo", apn: "zap.vivo.com.br", username: "vivo", password: "vivo" },
    });
  });

  it("tells carriers on one code apart by the SIM's name, the primary mark, then the home network", () => {
    const shared = `<serviceproviders format="2.0"><country code="us">
      <provider><name>T-Mobile</name><gsm><network-id mcc="310" mnc="260"/>
        <apn value="fast.t-mobile.com"><usage type="internet"/></apn></gsm></provider>
      <provider><name>Mint Mobile</name><gsm><network-id mcc="310" mnc="260"/>
        <apn value="wholesale"><usage type="internet"/></apn></gsm></provider>
      <provider><name>US Mobile</name><gsm><network-id mcc="310" mnc="260"/>
        <apn value="pwg"><usage type="internet"/></apn></gsm></provider>
    </country></serviceproviders>`;
    const providers = providersFor(shared, "310260");
    const apnOf = (identity: ReturnType<typeof sim>): string => {
      const answer = resolveApn(providers, identity);
      return answer.kind === "apn" ? answer.entry.apn : answer.kind;
    };
    assert.equal(apnOf(sim("", "Mint")), "wholesale");
    assert.equal(apnOf(sim("", "T-Mobile")), "fast.t-mobile.com");
    assert.equal(apnOf(sim("", "", "T-Mobile")), "fast.t-mobile.com", "the home network names its own carrier");
    assert.equal(apnOf(sim("", "", "")), "choose");
    const marked = providersFor(shared.replace("<provider><name>US Mobile", '<provider primary="true"><name>US Mobile'), "310260");
    const answer = resolveApn(marked, sim("", "", "T-Mobile"));
    assert.equal(answer.kind === "apn" ? answer.entry.apn : answer.kind, "pwg", "the primary mark comes before the network's name");
  });

  it("matches a short carrier name only exactly, and agrees when every carrier uses one APN", () => {
    const three = `<serviceproviders format="2.0"><country code="gb">
      <provider><name>Superdrug</name><gsm><network-id mcc="234" mnc="20"/>
        <apn value="superdrug.net"><usage type="internet"/></apn></gsm></provider>
      <provider><name>3</name><gsm><network-id mcc="234" mnc="20"/>
        <apn value="three.co.uk"><usage type="internet"/></apn></gsm></provider>
    </country></serviceproviders>`;
    const providers = providersFor(three, "23420");
    const answer = resolveApn(providers, sim("", "3"));
    assert.equal(answer.kind === "apn" ? answer.entry.apn : answer.kind, "three.co.uk");
    assert.equal(resolveApn(providers, sim("", "Superdrug 3G")).kind, "apn");
    const same = providersFor(three.replace("superdrug.net", "three.co.uk"), "23420");
    assert.equal(resolveApn(same, sim("", "")).kind, "apn", "carriers that share an APN need no choice");
  });

  it("counts a combined use that includes the internet, and a distinctive word the names share", () => {
    const att = `<serviceproviders format="2.0"><country code="us">
      <provider><name>AT&amp;T</name><gsm><network-id mcc="310" mnc="410"/>
        <apn value="NXTGENPHONE"><usage type="mms-internet-hipri"/></apn></gsm></provider>
      <provider><name>Straight Talk</name><gsm><network-id mcc="310" mnc="410"/>
        <apn value="att.mvno"><usage type="internet"/></apn></gsm></provider>
    </country></serviceproviders>`;
    const answer = resolveApn(providersFor(att, "310410"), sim("", "AT&T", "AT&T"));
    assert.equal(answer.kind === "apn" ? answer.entry.apn : answer.kind, "NXTGENPHONE");
    const de = `<serviceproviders format="2.0"><country code="de">
      <provider><name>T-Mobile (Telekom)</name><gsm><network-id mcc="262" mnc="01"/>
        <apn value="internet.telekom"><usage type="internet"/></apn></gsm></provider>
      <provider><name>Congstar</name><gsm><network-id mcc="262" mnc="01"/>
        <apn value="internet.t-mobile"><usage type="internet"/></apn></gsm></provider>
    </country></serviceproviders>`;
    const telekom = resolveApn(providersFor(de, "26201"), sim("", "Telekom.de", "Telekom.de"));
    assert.equal(telekom.kind === "apn" ? telekom.entry.apn : telekom.kind, "internet.telekom");
    const generic = resolveApn(providersFor(de, "26201"), sim("", "Mobile", ""));
    assert.equal(generic.kind, "choose", "a word every carrier uses tells none apart");
  });
});
