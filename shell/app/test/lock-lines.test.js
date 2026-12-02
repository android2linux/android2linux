import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lockLines } from "../src/lib/lock-lines.js";

/** @import { TasksState } from "../../contract.ts" */
/** @import { LockPrivacy } from "../src/lib/lock-lines.js" */

/** @type {TasksState} */
const tasks = {
  projects: [{ id: "a", name: "Alpha", color: "#111111", lock: "titles", created: 0 }],
  tasks: [
    { id: "1", title: "Send report", project: "a", due: null, time: "14:30", today: true, done: false, doneAt: null, created: 0 },
    { id: "2", title: "Read mail", project: "a", due: null, time: null, today: true, done: true, doneAt: 1, created: 0 },
  ],
  duties: [],
  today: [
    { kind: "task", id: "1", title: "Send report", time: "14:30", done: false, project: "a" },
    { kind: "task", id: "2", title: "Read mail", time: null, done: true, project: "a" },
  ],
  done: 1,
  total: 3,
};

/** @type {LockPrivacy} */
const privacy = { messages: "count", task: "title", weather: true, music: true };

const input = (patch = {}) => ({
  messages: { count: 3, senders: ["Ana", "Ben"] },
  tasks,
  weather: { temp: 27, code: 0, icon: "sun", place: "Rio de Janeiro" },
  playing: { title: "Slow Tide", artist: "The Coast" },
  battery: { level: 12, charging: false, low: true },
  privacy,
  ...patch,
});

const kinds = (patch = {}) => lockLines(input(patch)).map((line) => line.kind);

describe("the lock's lines", () => {
  it("puts the lines in order and only those with something to say", () => {
    assert.deepEqual(kinds(), ["messages", "next", "weather", "playing", "battery"]);
  });

  it("shows messages as a count or as names", () => {
    const count = lockLines(input()).find((line) => line.kind === "messages");
    assert.deepEqual(count, { kind: "messages", label: "Messages", text: "3 new", detail: "" });
    const names = lockLines(input({ privacy: { ...privacy, messages: "names" } })).find((line) => line.kind === "messages");
    assert.deepEqual(names, { kind: "messages", label: "Messages", text: "Ana, Ben", detail: "3 new" });
    assert.equal(kinds({ messages: { count: 0, senders: [] } }).includes("messages"), false);
  });

  it("shows the next task's title or only how many are left", () => {
    const title = lockLines(input()).find((line) => line.kind === "next");
    assert.deepEqual(title, { kind: "next", label: "Next", text: "Send report", detail: "14:30" });
    const count = lockLines(input({ privacy: { ...privacy, task: "count" } })).find((line) => line.kind === "next");
    assert.deepEqual(count, { kind: "next", label: "Next", text: "2 left", detail: "14:30" });
  });

  it("shows the weather only when allowed", () => {
    const weather = lockLines(input()).find((line) => line.kind === "weather");
    assert.deepEqual(weather, { kind: "weather", label: "Weather", text: "27\u00b0 clear", detail: "Rio de Janeiro" });
    assert.equal(kinds({ privacy: { ...privacy, weather: false } }).includes("weather"), false);
    assert.equal(kinds({ weather: null }).includes("weather"), false);
  });

  it("shows what plays only when allowed and when something plays", () => {
    const playing = lockLines(input()).find((line) => line.kind === "playing");
    assert.deepEqual(playing, { kind: "playing", label: "Playing", text: "Slow Tide", detail: "The Coast" });
    assert.equal(kinds({ privacy: { ...privacy, music: false } }).includes("playing"), false);
    assert.equal(kinds({ playing: null }).includes("playing"), false);
  });

  it("shows the battery only when charging or low", () => {
    const low = lockLines(input()).find((line) => line.kind === "battery");
    assert.deepEqual(low, { kind: "battery", label: "Battery", text: "12%", detail: "low" });
    const charging = lockLines(input({ battery: { level: 80, charging: true, low: false } })).find((line) => line.kind === "battery");
    assert.deepEqual(charging, { kind: "battery", label: "Battery", text: "80%", detail: "charging" });
    assert.equal(kinds({ battery: { level: 80, charging: false, low: false } }).includes("battery"), false);
    assert.equal(kinds({ battery: null }).includes("battery"), false);
  });

  it("answers nothing for empty inputs", () => {
    const empty = lockLines({
      messages: { count: 0, senders: [] },
      tasks: { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 },
      weather: null,
      playing: null,
      battery: null,
      privacy,
    });
    assert.deepEqual(empty, []);
  });
});
