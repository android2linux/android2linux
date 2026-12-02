import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Contacts, contactsService } from "../src/contacts.ts";
import { Args } from "../host/service.ts";
import type { Contact } from "../contract.ts";

interface Store {
  root: string;
  home: string;
  dir: string;
}

const withStore = (run: (store: Store) => void): void => {
  const root = mkdtempSync(join(tmpdir(), "os-contacts-"));
  try {
    const home = join(root, "home");
    const dir = join(home, ".local/share/carlos");
    mkdirSync(dir, { recursive: true });
    run({ root, home, dir });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const vcard = (home: string, name: string, text: string): string => {
  const path = join(home, name);
  writeFileSync(path, text);
  return path;
};

const contact = (name: string, numbers: { number: string; kind: string }[]): Contact => ({
  id: "",
  name,
  numbers,
  favorite: false,
});

describe("contacts", () => {
  it("reads a vCard 2.1 with QUOTED-PRINTABLE UTF-8 and a bare TEL type", () => {
    withStore(({ home, dir }) => {
      const text = [
        "BEGIN:VCARD",
        "VERSION:2.1",
        "N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Silva;Jos=C3=A9;;;",
        "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 Silva",
        "TEL;CELL:+55 21 5550-0101",
        "TEL;HOME;VOICE:+55 21 5550-0102",
        "END:VCARD",
        "",
      ].join("\r\n");
      vcard(home, "old.vcf", text);
      const contacts = new Contacts({ dir, home });
      const answer = contacts.import("old.vcf");
      assert.equal(answer.added, 1);
      assert.equal(answer.contacts[0]?.name, "José Silva");
      assert.deepEqual(answer.contacts[0]?.numbers, [
        { number: "+55 21 5550-0101", kind: "mobile" },
        { number: "+55 21 5550-0102", kind: "home" },
      ]);
    });
  });

  it("unfolds a vCard 3.0 line and maps TYPE=CELL and TYPE=WORK", () => {
    withStore(({ home, dir }) => {
      const text = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:Ana ",
        " Maria",
        "TEL;TYPE=CELL,VOICE:+55 21 5550-0103",
        "TEL;TYPE=WORK:+55 21 5550-0104",
        "END:VCARD",
        "",
      ].join("\r\n");
      vcard(home, "three.vcf", text);
      const contacts = new Contacts({ dir, home });
      contacts.import("three.vcf");
      assert.equal(contacts.contacts()[0]?.name, "Ana Maria");
      assert.deepEqual(
        contacts.contacts()[0]?.numbers.map((number) => number.kind),
        ["mobile", "work"],
      );
    });
  });

  it("takes the name from N when a vCard 4.0 has no FN", () => {
    withStore(({ home, dir }) => {
      const text = [
        "BEGIN:VCARD",
        "VERSION:4.0",
        "N:Silva;Joao;;;",
        "TEL;type=home:+55 21 5550-0105",
        "END:VCARD",
        "",
      ].join("\r\n");
      vcard(home, "four.vcf", text);
      const contacts = new Contacts({ dir, home });
      contacts.import("four.vcf");
      assert.equal(contacts.contacts()[0]?.name, "Joao Silva");
      assert.equal(contacts.contacts()[0]?.numbers[0]?.kind, "home");
    });
  });

  it("merges a card's new numbers into the contact with the same name", () => {
    withStore(({ home, dir }) => {
      const contacts = new Contacts({ dir, home });
      contacts.save(contact("Alice", [{ number: "+55 21 5550-0110", kind: "mobile" }]));
      const text = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:alice",
        "TEL;TYPE=CELL:21 5550-0110",
        "TEL;TYPE=WORK:+55 21 5550-0111",
        "END:VCARD",
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:Bob",
        "TEL;TYPE=CELL:+55 21 5550-0112",
        "END:VCARD",
        "",
      ].join("\r\n");
      vcard(home, "merge.vcf", text);
      const answer = contacts.import("merge.vcf");
      assert.equal(answer.added, 1);
      assert.equal(answer.contacts.length, 2);
      const alice = answer.contacts.find((entry) => entry.name === "Alice");
      assert.equal(alice?.numbers.length, 2);
      assert.equal(alice?.numbers[1]?.kind, "work");
      const again = contacts.import("merge.vcf");
      assert.equal(again.added, 0);
      assert.equal(again.contacts.find((entry) => entry.name === "Alice")?.numbers.length, 2);
    });
  });

  it("refuses a file outside the home, without .vcf, missing or over 5 MB", () => {
    withStore(({ root, home, dir }) => {
      const contacts = new Contacts({ dir, home });
      writeFileSync(join(root, "outside.vcf"), "BEGIN:VCARD\r\nFN:Out\r\nTEL:+552155500120\r\nEND:VCARD\r\n");
      assert.deepEqual(contacts.import("../outside.vcf"), { added: 0, contacts: [] });
      assert.deepEqual(contacts.import(join(root, "outside.vcf")), { added: 0, contacts: [] });
      vcard(home, "notes.txt", "BEGIN:VCARD\r\nFN:Text\r\nEND:VCARD\r\n");
      assert.deepEqual(contacts.import("notes.txt"), { added: 0, contacts: [] });
      assert.deepEqual(contacts.import("missing.vcf"), { added: 0, contacts: [] });
      writeFileSync(join(home, "big.vcf"), Buffer.alloc(5 * 1024 * 1024 + 1, 65));
      assert.deepEqual(contacts.import("big.vcf"), { added: 0, contacts: [] });
    });
  });

  it("matches numbers by their digits, including the last eight", () => {
    withStore(({ home, dir }) => {
      const contacts = new Contacts({ dir, home });
      contacts.save(contact("Mae", [{ number: "+55 21 5550-0142", kind: "mobile" }]));
      contacts.save(contact("Short", [{ number: "1234", kind: "home" }]));
      assert.equal(contacts.nameFor("21 5550-0142"), "Mae");
      assert.equal(contacts.nameFor("+552155500142"), "Mae");
      assert.equal(contacts.nameFor("+55 21 5550-0199"), "");
      assert.equal(contacts.nameFor("56781234"), "");
      assert.equal(contacts.nameFor("1234"), "Short");
    });
  });

  it("writes atomically, changes and deletes, and reads back from disk", () => {
    withStore(({ home, dir }) => {
      const first = new Contacts({ dir, home });
      const saved = first.save({ ...contact("Carol", [{ number: "+55 21 5550-0130", kind: "mobile" }]), favorite: true });
      const id = saved[0]?.id ?? "";
      assert.match(id, /^[a-z0-9]+$/);

      const second = new Contacts({ dir, home });
      assert.equal(second.contacts()[0]?.favorite, true);
      second.save({ id, name: "Carol Lima", numbers: [{ number: "+55 21 5550-0131", kind: "work" }], favorite: true });
      assert.equal(second.contacts()[0]?.name, "Carol Lima");

      const third = new Contacts({ dir, home });
      assert.equal(third.contacts()[0]?.name, "Carol Lima");
      assert.deepEqual(third.delete(id), []);
      assert.deepEqual(new Contacts({ dir, home }).contacts(), []);
    });
  });
});

describe("contacts service", () => {
  it("answers its name, methods, and a call reaches the module", async () => {
    const root = mkdtempSync(join(tmpdir(), "os-contacts-"));
    try {
      const home = join(root, "home");
      const dir = join(home, ".local/share/carlos");
      mkdirSync(dir, { recursive: true });
      const service = contactsService(new Contacts({ dir, home }));
      assert.equal(service.name, "contacts");
      assert.deepEqual(service.methods.map((entry) => entry.name), [
        "contacts",
        "saveContact",
        "deleteContact",
        "importContacts",
      ]);
      assert.deepEqual(service.events, []);
      const saved = await service.methods[1]?.invoke(
        new Args([contact("Eve", [{ number: "+55 21 5550-0150", kind: "mobile" }])]),
      );
      assert.equal((saved as Contact[]).length, 1);
      assert.equal((saved as Contact[])[0]?.name, "Eve");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
