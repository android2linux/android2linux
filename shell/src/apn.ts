/**
 * @file The carrier database's access points: read serviceproviders.xml for the SIM's home
 * MCC+MNC, keep its internet APNs, and choose one only when the SIM and the database leave no
 * doubt. No I/O: callers read the file and hand its text over.
 */
import type { MobileApnEntry } from "../contract.ts";

export interface ApnProvider {
  name: string;
  /** The database marks the network's own carrier `primary="true"` on a few shared codes. */
  primary: boolean;
  gid1: string[];
  apns: MobileApnEntry[];
}

/** What the SIM and the modem say about who the carrier is. */
export interface SimIdentity {
  /** The SIM's group identifier, as hex; "" when it has none. */
  gid1: string;
  /** The name the SIM gives its carrier (its SPN), e.g. "Claro BR" or "Mint". */
  spn: string;
  /** The network the phone is registered on at home, e.g. "T-Mobile"; "" when roaming or unknown. */
  network: string;
}

export type ApnResolution =
  | { kind: "apn"; entry: MobileApnEntry }
  | { kind: "none" }
  | { kind: "choose" };

const decode = (text: string): string =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'");

/** An attribute's value from a tag's text, with either kind of quote; "" when it is absent. */
const attribute = (tag: string, name: string): string => {
  const pattern = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i");
  const found = pattern.exec(tag);
  if (found === null) return "";
  return decode(found[1] !== undefined ? found[1] : found[2] ?? "");
};

/** The first element's text inside a block, with its tags left out; "" when it is absent. */
const inner = (block: string, tag: string): string => {
  const pattern = new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)</" + tag + "\\s*>", "i");
  const found = pattern.exec(block);
  return found === null ? "" : decode(found[1] ?? "").trim();
};

/** Every block of one tag, in document order; a self-closing tag is a block of its own. */
const blocks = (text: string, tag: string): string[] => {
  const list: string[] = [];
  const open = new RegExp("<" + tag + "(\\s[^>]*)?>", "gi");
  let match = open.exec(text);
  while (match !== null) {
    const start = match.index;
    const openEnd = start + match[0].length;
    if (match[0].endsWith("/>")) {
      list.push(text.slice(start, openEnd));
      match = open.exec(text);
      continue;
    }
    const closeAt = text.indexOf("</" + tag + ">", openEnd);
    if (closeAt < 0) {
      match = open.exec(text);
      continue;
    }
    const end = closeAt + ("</" + tag + ">").length;
    list.push(text.slice(start, end));
    open.lastIndex = end;
    match = open.exec(text);
  }
  return list;
};

const internetApn = (block: string): boolean => {
  const pattern = /<usage\b[^>]*>/gi;
  let found = pattern.exec(block);
  while (found !== null) {
    // A combined use counts too: AT&T's are "mms-internet-hipri".
    if (attribute(found[0], "type").toLowerCase().split("-").includes("internet")) return true;
    found = pattern.exec(block);
  }
  return false;
};

/**
 * Every provider whose network-id is `code`, in document order, with its gid1 values and its
 * internet APNs. Its provider name is kept on each entry; mms and other uses are left out, and so
 * is an APN that declares no use at all; resolveApn tells them apart by the SIM's gid1.
 */
export const providersFor = (xml: string, code: string): ApnProvider[] => {
  const target = code.trim();
  if (target.length === 0) return [];
  const providers: ApnProvider[] = [];
  for (const block of blocks(xml, "provider")) {
    let matches = false;
    const networkPattern = /<network-id\b[^>]*>/gi;
    let network = networkPattern.exec(block);
    while (network !== null) {
      const mcc = attribute(network[0], "mcc");
      const mnc = attribute(network[0], "mnc");
      if (mcc.length > 0 && mcc + mnc === target) {
        matches = true;
        break;
      }
      network = networkPattern.exec(block);
    }
    if (!matches) continue;
    const gid1s: string[] = [];
    const gidPattern = /<gid1\b[^>]*>([\s\S]*?)<\/gid1\s*>/gi;
    let gid = gidPattern.exec(block);
    while (gid !== null) {
      const value = decode(gid[1] ?? "").trim();
      if (value.length > 0) gid1s.push(value);
      gid = gidPattern.exec(block);
    }
    const name = inner(block, "name");
    const apns: MobileApnEntry[] = [];
    for (const apnBlock of blocks(block, "apn")) {
      if (!internetApn(apnBlock)) continue;
      const open = /^<apn\b[^>]*>/i.exec(apnBlock);
      const value = open === null ? "" : attribute(open[0], "value");
      if (value.length === 0) continue;
      apns.push({
        provider: name,
        apn: value,
        username: inner(apnBlock, "username"),
        password: inner(apnBlock, "password"),
      });
    }
    const open = /^<provider\b[^>]*>/i.exec(block);
    const primary = open !== null && attribute(open[0], "primary").toLowerCase() === "true";
    providers.push({ name, primary, gid1: gid1s, apns });
  }
  return providers;
};

/** A carrier's name as words for matching: lower case, letters and digits. */
const words = (name: string): string[] => name.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 0);

/** Words in carrier names that tell no carrier apart. */
const COMMON = new Set(["mobile", "mobil", "mobiles", "wireless", "telecom", "cellular", "net", "sim", "the", "and", "lte", "gsm", "prepaid"]);

/**
 * Whether two carrier names are the same carrier: the shorter one's words stand in a row in the
 * longer one ("Claro" in "Claro BR", "T-Mobile" in "T-Mobile (Telekom)", but not in "Mint
 * Mobile"; never a name of only common words, like "Mobile"), or they are one word written apart
 * ("StraightTalk", "Straight Talk").
 */
const sameCarrier = (a: string, b: string): boolean => {
  const x = words(a);
  const y = words(b);
  if (x.length === 0 || y.length === 0) return false;
  if (x.join("") === y.join("")) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.every((word) => COMMON.has(word))) return false;
  for (let start = 0; start + short.length <= long.length; start += 1) {
    let all = true;
    for (let index = 0; index < short.length; index += 1) if (long[start + index] !== short[index]) all = false;
    if (all) return true;
  }
  return false;
};

/**
 * Whether two carrier names share a word that names a carrier ("Telekom.de" and "T-Mobile
 * (Telekom)"): three letters or more, and not a word every carrier uses. Weaker than sameCarrier,
 * so it is tried after it.
 */
const shareWord = (a: string, b: string): boolean => {
  const mine = words(a).filter((word) => word.length >= 3 && !COMMON.has(word));
  const theirs = new Set(words(b));
  for (const word of mine) if (theirs.has(word)) return true;
  return false;
};

/**
 * carlOS's automatic choice among the carriers that share the SIM's code, by what tells them
 * apart, most certain first: the SIM's gid1 named by a carrier (Android's way); the SIM's own
 * name for its carrier (its SPN: "Mint" is Mint Mobile, not T-Mobile), whole or by a word they
 * share; the database's primary carrier; the home network's name the same two ways, which names
 * the network's own carrier. A carrier that names a
 * gid1 the SIM does not have is never the SIM's. One carrier left, or several that use the same
 * APN, is the answer; none, or several with different APNs, is left for the person to decide.
 */
export const resolveApn = (providers: ApnProvider[], sim: SimIdentity): ApnResolution => {
  const want = sim.gid1.trim().toLowerCase();
  const usable: ApnProvider[] = [];
  for (const provider of providers) if (provider.apns.length > 0) usable.push(provider);
  const named: ApnProvider[] = [];
  const open: ApnProvider[] = [];
  for (const provider of usable) {
    if (provider.gid1.length === 0) open.push(provider);
    else for (const value of provider.gid1) {
      if (want.length > 0 && value.trim().toLowerCase() === want) {
        named.push(provider);
        break;
      }
    }
  }
  const steps: ApnProvider[][] = [
    named,
    open.filter((provider) => sameCarrier(provider.name, sim.spn)),
    open.filter((provider) => shareWord(sim.spn, provider.name)),
    open.filter((provider) => provider.primary),
    open.filter((provider) => sameCarrier(provider.name, sim.network)),
    open.filter((provider) => shareWord(sim.network, provider.name)),
    open,
  ];
  for (const candidates of steps) {
    if (candidates.length === 0) continue;
    const first = candidates[0]?.apns[0];
    if (first === undefined) continue;
    let agree = true;
    for (const provider of candidates) if (provider.apns[0]?.apn !== first.apn) agree = false;
    return agree ? { kind: "apn", entry: first } : { kind: "choose" };
  }
  return { kind: "none" };
};
