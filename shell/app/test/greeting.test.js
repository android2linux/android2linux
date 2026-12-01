import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { firstName, greetingFor, greetingForHour } from "../src/lib/greeting.js";

describe("greeting", () => {
  it("says the hour's greeting", () => {
    assert.equal(greetingForHour(5), "Good morning");
    assert.equal(greetingForHour(11), "Good morning");
    assert.equal(greetingForHour(12), "Good afternoon");
    assert.equal(greetingForHour(17), "Good afternoon");
    assert.equal(greetingForHour(18), "Good evening");
    assert.equal(greetingForHour(3), "Good evening");
  });

  it("wraps an hour outside the day", () => {
    assert.equal(greetingForHour(-1), "Good evening");
    assert.equal(greetingForHour(30), "Good morning");
  });

  it("says Hello on the first run", () => {
    assert.equal(greetingFor(9, true), "Hello");
    assert.equal(greetingFor(9, false), "Good morning");
  });

  it("greets the person by their first name", () => {
    assert.equal(firstName("Jane Doe"), "Jane");
    assert.equal(firstName("  Alan  "), "Alan");
    assert.equal(firstName(""), "");
  });
});
