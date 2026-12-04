import assert from "node:assert/strict";
import test from "node:test";
import { avatarChar, avatarColour, contactFor, digitsOf, filterConversations, formatTime, nameFor } from "../src/lib/messages.js";

/** @import { Contact, Conversation } from "../../contract.ts" */

/** @type {Contact[]} */
const contacts = [
  { id: "a", name: "Ana Souza", numbers: [{ number: "+55 21 5550-0100", kind: "mobile" }], favorite: true },
  { id: "b", name: "Bruno", numbers: [{ number: "+55 11 5555-0120", kind: "work" }], favorite: false },
];

/** @type {Conversation[]} */
const conversations = [
  { number: "+55 21 5550-0100", last: "See you at nine", at: 1, unread: 0 },
  { number: "+55 11 5555-0120", last: "The report is ready", at: 2, unread: 2 },
];

test("the avatar letter is the first letter, or the first digit of a number", () => {
  assert.equal(avatarChar("Ana"), "A");
  assert.equal(avatarChar("+55 21 5550"), "5");
  assert.equal(avatarChar("   "), "?");
});

test("digits are what is left of a number", () => {
  assert.equal(digitsOf("+55 (21) 5550-0100"), "552155500100");
});

test("a contact is found by the same digits or the last eight", () => {
  assert.equal(contactFor(contacts, "552155500100")?.name, "Ana Souza");
  assert.equal(contactFor(contacts, "021 5550-0100")?.name, "Ana Souza");
  assert.equal(contactFor(contacts, "+44 20 0000-0000"), null);
});

test("a number without a contact keeps its own text", () => {
  assert.equal(nameFor(contacts, "+55 21 5550-0100"), "Ana Souza");
  assert.equal(nameFor(contacts, "+55 21 5550-0199"), "+55 21 5550-0199");
});

test("the search looks at the name, the number and the last line", () => {
  assert.deepEqual(filterConversations(conversations, "bruno", contacts).map((entry) => entry.number), ["+55 11 5555-0120"]);
  assert.deepEqual(filterConversations(conversations, "nine", contacts).map((entry) => entry.number), ["+55 21 5550-0100"]);
  assert.deepEqual(filterConversations(conversations, "0120", contacts).map((entry) => entry.number), ["+55 11 5555-0120"]);
  assert.equal(filterConversations(conversations, "", contacts).length, 2);
});

test("an avatar colour is one of the palette's tokens", () => {
  assert.match(avatarColour("Ana"), /^var\(--color-[a-z]+\)$/);
});

test("a time that is not a date is left empty", () => {
  assert.equal(formatTime(Number.NaN), "");
});
