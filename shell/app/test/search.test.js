import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { looksLikeAddress, readTask } from "../src/lib/search.js";

describe("looksLikeAddress", () => {
  it("takes hosts, localhost, IPs and schemes", () => {
    for (const value of ["example.com", "news.ycombinator.com/item?id=1", "localhost:8080", "192.168.0.1", "https://x.com", "[::1]:3000"]) assert.equal(looksLikeAddress(value), true, value);
  });

  it("leaves words and phrases", () => {
    for (const value of ["hello", "dentist tomorrow", ".com", "a..b", "end."]) assert.equal(looksLikeAddress(value), false, value);
  });
});

describe("readTask", () => {
  it("reads the day and the time out of the title", () => {
    assert.deepEqual(readTask("dentist tomorrow at 3pm"), { title: "Dentist", caption: "Tomorrow · 15:00 · a task" });
  });

  it("reads Portuguese day and time words", () => {
    assert.deepEqual(readTask("comprar pão amanhã às 9h"), { title: "Comprar pão", caption: "Tomorrow · 09:00 · a task" });
  });

  it("keeps a phrase with no day or time as it is", () => {
    assert.deepEqual(readTask("book the flat"), { title: "Book the flat", caption: "a task" });
  });

  it("takes a 24-hour time", () => {
    assert.deepEqual(readTask("call Ana friday 18:30"), { title: "Call Ana", caption: "Friday · 18:30 · a task" });
  });
});
