/**
 * @file The person's contacts: names, their numbers and favourites, kept as carlOS's `contact`
 * model (its hooks trim a name and keep each number once), and an import of the vCards Google
 * Contacts and Android export. The old `contacts.json` is brought in once. The rows are read into
 * a cache so a call's or a message's name is found at once. Numbers are matched by their digits,
 * never written to a log.
 */
import { existsSync, readFileSync, realpathSync, renameSync, statSync } from "node:fs";
import { isAbsolute, join, resolve, sep } from "node:path";
import type { Contact, ContactNumber } from "../contract.ts";
import { recordOf } from "../host/check.ts";
import { onChange } from "@lightstart/light/model";
import contactModel from "@carlos/models/contact.ts";
import { sameNumber } from "@carlos/models/rules.ts";
import { readJson } from "../host/json-file.ts";
import { defineService, method, type Service } from "../host/service.ts";

/** The largest vCard file this will read. */
const MAX_VCARD = 5 * 1024 * 1024;

export interface ContactsOptions {
  /** The directory the old `contacts.json` lives in. */
  dir: string;
  /** The home a `.vcf` import is read under. */
  home: string;
}

const stringOf = (value: unknown): string => (typeof value === "string" ? value : "");

const kindOf = (value: unknown): ContactNumber["kind"] =>
  value === "mobile" || value === "home" || value === "work" || value === "other" ? value : "other";

const numberOf = (value: unknown): ContactNumber | null => {
  const record = recordOf(value);
  if (record === null) return null;
  const number = stringOf(record["number"]).trim();
  if (number.length === 0) return null;
  return { number, kind: kindOf(record["kind"]) };
};

const contactOf = (value: unknown, requireId = true): Contact | null => {
  const record = recordOf(value);
  if (record === null) return null;
  const id = stringOf(record["id"]).trim();
  if (requireId && id.length === 0) return null;
  const numbers: ContactNumber[] = [];
  if (Array.isArray(record["numbers"])) {
    for (const item of record["numbers"]) {
      const number = numberOf(item);
      if (number !== null) numbers.push(number);
    }
  }
  return { id, name: stringOf(record["name"]).trim(), numbers, favorite: record["favorite"] === true };
};

const copy = (contact: Contact): Contact => ({
  id: contact.id,
  name: contact.name,
  numbers: contact.numbers.map((number) => ({ number: number.number, kind: number.kind })),
  favorite: contact.favorite,
});

/** The display name of a vCard's N property: given and family, in that order. */
const nameFromN = (value: string): string => {
  const parts = value.split(";");
  const family = (parts[0] ?? "").trim();
  const given = (parts[1] ?? "").trim();
  return [given, family].filter((part) => part.length > 0).join(" ");
};

const unescape = (value: string): string =>
  value.replace(/\\([\\,;nN])/g, (_match: string, letter: string) => (letter === "n" || letter === "N" ? "\n" : letter));

/** QUOTED-PRINTABLE's =XX bytes, read back as text in the property's charset. */
const decodeQuotedPrintable = (value: string, charset: string): string => {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const character = value.charAt(i);
    if (character === "=") {
      const next = value.charAt(i + 1);
      if (next === "\n") {
        i += 1;
        continue;
      }
      if (next === "\r" && value.charAt(i + 2) === "\n") {
        i += 2;
        continue;
      }
      const hex = value.slice(i + 1, i + 3);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    for (const byte of Buffer.from(character, "utf8")) bytes.push(byte);
  }
  const lower = charset.toLowerCase();
  if (lower.includes("8859-1") || lower.includes("latin1")) return Buffer.from(bytes).toString("latin1");
  return Buffer.from(bytes).toString("utf8");
};

interface Property {
  name: string;
  params: string[];
  value: string;
}

/** The property's value, decoded for QUOTED-PRINTABLE and its charset. */
const decode = (property: Property): string => {
  let value = property.value;
  let quoted = false;
  let charset = "";
  for (const param of property.params) {
    const upper = param.toUpperCase();
    if (upper === "QUOTED-PRINTABLE" || upper === "ENCODING=QUOTED-PRINTABLE") quoted = true;
    if (upper.startsWith("CHARSET=")) charset = param.slice(param.indexOf("=") + 1);
  }
  if (quoted) value = decodeQuotedPrintable(value, charset);
  return value;
};

/** The kind a TEL property's parameters name: TYPE=CELL, a bare CELL (2.1), or other. */
const kindFromParams = (params: string[]): ContactNumber["kind"] => {
  for (const param of params) {
    const upper = param.toUpperCase();
    const equals = upper.indexOf("=");
    const key = equals >= 0 ? upper.slice(0, equals) : "";
    if (key.length > 0 && key !== "TYPE") continue;
    const values = (equals >= 0 ? upper.slice(equals + 1) : upper).split(",");
    for (const value of values) {
      if (value === "CELL" || value === "MOBILE" || value === "IPHONE") return "mobile";
      if (value === "HOME") return "home";
      if (value === "WORK") return "work";
    }
  }
  return "other";
};

const propertyOf = (line: string): Property | null => {
  const colon = line.indexOf(":");
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const pieces = head.split(";");
  const name = (pieces[0] ?? "").trim().toUpperCase();
  if (name.length === 0) return null;
  return { name, params: pieces.slice(1).map((piece) => piece.trim()), value: line.slice(colon + 1) };
};

interface RawCard {
  name: string;
  givenName: string;
  numbers: ContactNumber[];
}

/** The cards of a vCard 2.1, 3.0 or 4.0 file, unfolded and decoded. */
const cardsOf = (text: string): RawCard[] => {
  const unfolded = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").replace(/=\n/g, "");
  const cards: RawCard[] = [];
  let card: RawCard | null = null;
  for (const line of unfolded.split("\n")) {
    const trimmed = line.trim();
    if (/^BEGIN:VCARD$/i.test(trimmed)) {
      card = { name: "", givenName: "", numbers: [] };
      continue;
    }
    if (/^END:VCARD$/i.test(trimmed)) {
      if (card !== null && card.name.trim().length === 0) card.name = card.givenName.trim();
      if (card !== null && card.name.trim().length > 0) cards.push(card);
      card = null;
      continue;
    }
    if (card === null || trimmed.length === 0) continue;
    const property = propertyOf(line);
    if (property === null) continue;
    if (property.name === "FN" && card.name.trim().length === 0) {
      card.name = unescape(decode(property)).trim();
    } else if (property.name === "N" && card.givenName.trim().length === 0) {
      card.givenName = nameFromN(unescape(decode(property)));
    } else if (property.name === "TEL") {
      let number = decode(property).trim();
      if (/^tel:/i.test(number)) number = number.slice(4).trim();
      if (number.length === 0) continue;
      if (card.numbers.some((entry) => sameNumber(entry.number, number))) continue;
      card.numbers.push({ number, kind: kindFromParams(property.params) });
    }
  }
  return cards;
};

export class Contacts {
  dir: string;
  home: string;
  /** The contact rows as last read, so a name is found at once (a call's log, a message's sender). */
  private people: Contact[];
  private stopWatching: (() => void) | null;

  constructor(options: ContactsOptions) {
    this.dir = options.dir;
    this.home = options.home;
    this.people = [];
    this.stopWatching = null;
  }

  private file(): string {
    return join(this.dir, "contacts.json");
  }

  /**
   * Bring the old `contacts.json` into the model once (when it holds no contact yet; the file is kept
   * as `contacts.json.bak`), read the rows, and read them again whenever the model changes.
   */
  async open(): Promise<void> {
    if (existsSync(this.file())) {
      if ((await contactModel.count()) === 0) {
        const parsed = readJson(this.file());
        const wrapper = recordOf(parsed);
        const list = Array.isArray(parsed) ? parsed : wrapper !== null && Array.isArray(wrapper["contacts"]) ? wrapper["contacts"] : [];
        for (const item of list) {
          const contact = contactOf(item);
          if (contact !== null) await contactModel.add({ id: contact.id, name: contact.name, numbers: contact.numbers.map((entry) => ({ number: entry.number, kind: entry.kind })), favorite: contact.favorite });
        }
      }
      try {
        renameSync(this.file(), this.file() + ".bak");
      } catch {
        // Left where it is: the model holds its rows, so the next start only tries again.
      }
    }
    await this.reload();
    if (this.stopWatching === null) this.stopWatching = onChange("contact", undefined, () => void this.reload());
  }

  private async reload(): Promise<void> {
    const people: Contact[] = [];
    for (const row of await contactModel.getAll({})) {
      const contact = contactOf(row);
      if (contact !== null) people.push(contact);
    }
    this.people = people;
  }

  /** Every contact, in the store's order. */
  contacts(): Contact[] {
    return this.people.map(copy);
  }

  /** Add a contact (its id "") or change one; answers the whole list. */
  async save(value: unknown): Promise<Contact[]> {
    const contact = contactOf(value, false);
    if (contact === null) return this.contacts();
    const record = recordOf(value);
    const requested = record === null ? "" : stringOf(record["id"]).trim();
    const numbers = contact.numbers.map((entry) => ({ number: entry.number, kind: entry.kind }));
    if (requested.length > 0 && (await contactModel.exists({ id: requested }))) {
      await contactModel.edit(requested, { name: contact.name, numbers, favorite: contact.favorite });
    } else if (requested.length > 0) {
      await contactModel.add({ id: requested, name: contact.name, numbers, favorite: contact.favorite });
    } else {
      await contactModel.add({ name: contact.name, numbers, favorite: contact.favorite });
    }
    await this.reload();
    return this.contacts();
  }

  async delete(id: string): Promise<Contact[]> {
    if (id.length > 0 && (await contactModel.exists({ id }))) await contactModel.remove(id);
    await this.reload();
    return this.contacts();
  }

  /** The contact's name for a number, matched by its digits, or "". */
  nameFor(number: string): string {
    for (const contact of this.people) {
      if (contact.numbers.some((entry) => sameNumber(entry.number, number))) return contact.name;
    }
    return "";
  }

  /** The real path of a .vcf under the home, or "" when it may not be read. */
  private vcardPath(path: string): string {
    const text = path.trim();
    if (text.length === 0 || !text.toLowerCase().endsWith(".vcf")) return "";
    let real = "";
    try {
      real = realpathSync(isAbsolute(text) ? text : resolve(this.home, text));
    } catch {
      return "";
    }
    let root = "";
    try {
      root = realpathSync(this.home);
    } catch {
      root = resolve(this.home);
    }
    if (real !== root && !real.startsWith(root + sep)) return "";
    try {
      const stats = statSync(real);
      if (!stats.isFile() || stats.size > MAX_VCARD) return "";
    } catch {
      return "";
    }
    return real;
  }

  /** Add the cards of a .vcf under the home, merging those with a known name. */
  async import(path: string): Promise<{ added: number; contacts: Contact[] }> {
    const file = this.vcardPath(path);
    if (file.length === 0) return { added: 0, contacts: this.contacts() };
    let text = "";
    try {
      text = readFileSync(file, "utf8");
    } catch {
      return { added: 0, contacts: this.contacts() };
    }
    await this.reload();
    let added = 0;
    for (const card of cardsOf(text)) {
      const name = card.name.trim();
      if (name.length === 0) continue;
      const existing = this.people.find((contact) => contact.name.toLowerCase() === name.toLowerCase());
      if (existing !== undefined) {
        const fresh = card.numbers.filter((number) => !existing.numbers.some((entry) => sameNumber(entry.number, number.number)));
        if (fresh.length === 0) continue;
        for (const number of fresh) existing.numbers.push({ number: number.number, kind: number.kind });
        await contactModel.edit(existing.id, { numbers: existing.numbers.map((entry) => ({ number: entry.number, kind: entry.kind })) });
        continue;
      }
      const row = await contactModel.add({ name, numbers: card.numbers.map((entry) => ({ number: entry.number, kind: entry.kind })), favorite: false });
      const kept = contactOf(row);
      if (kept !== null) this.people.push(kept);
      added += 1;
    }
    await this.reload();
    return { added, contacts: this.contacts() };
  }
}

export const contactsService = (contacts: Contacts): Service =>
  defineService({
    name: "contacts",
    methods: [
      method("contacts", [], () => contacts.contacts()),
      method("saveContact", ["value"], (args) => contacts.save(args.value(0))),
      method("deleteContact", ["string"], (args) => contacts.delete(args.str(0))),
      method("importContacts", ["string"], (args) => contacts.import(args.str(0))),
    ],
    events: [],
  });
