import assert from "node:assert/strict";
import test from "node:test";
import { configureModel, onChange } from "@lightstart/light/model";
import { createStore, storeRequest } from "@lightstart/light/model/store";
import { createAdapter, registerStorageAdapter } from "@lightstart/light/model/adapter";
import { DeviceAdapter, acceptState } from "../src/lib/backend/adapter.js";
import task from "../src/models/task.js";
import project from "../src/models/project.js";
import duty from "../src/models/duty.js";
import today from "../src/models/today.js";
import contact from "../src/models/contact.js";
import call from "../src/models/call.js";

/** @typedef {import("../../contract.ts").TasksState} TasksState */
/** @typedef {import("../../contract.ts").Task} Task */

/**
 * @param {Partial<Task>} patch
 * @returns {Task}
 */
const taskRow = (patch) => ({ id: "t1", title: "Task", project: null, due: null, time: null, today: false, done: false, doneAt: null, created: 1, ...patch });

const fake = () => {
  /** @type {TasksState} */
  let state = { projects: [], tasks: [taskRow({ id: "t1", title: "Milk" }), taskRow({ id: "t2", title: "Bread", today: true })], duties: [], today: [], done: 0, total: 0 };
  /** @type {Map<string, Set<(value: unknown) => void>>} */
  const listeners = new Map();
  const calls = /** @type {string[]} */ ([]);
  /** @type {Array<{ id: string, name: string }>} */
  let people = [];
  let next = 3;
  /** @type {Record<string, (...args: never[]) => unknown>} */
  const api = {
    tasks: () => state,
    addTask: (/** @type {{ title: string }} */ input) => {
      state = { ...state, tasks: [...state.tasks, taskRow({ id: "t" + next++, title: input.title })] };
      return state;
    },
    updateTask: (/** @type {string} */ id, /** @type {Partial<Task>} */ patch) => {
      state = { ...state, tasks: state.tasks.map((row) => (row.id === id ? { ...row, ...patch } : row)) };
      return state;
    },
    contacts: () => people,
    saveContact: (/** @type {{ id: string, name: string }} */ value) => {
      people = value.id === "" ? [...people, { ...value, id: "c" + next++ }] : people.map((row) => (row.id === value.id ? value : row));
      return people;
    },
    calls: () => ({ current: null, log: [{ id: "k1", number: "1", name: "", direction: "in", missed: true, at: 1, seconds: 0 }], audio: { available: false, speaker: false, muted: false } }),
    deleteTask: (/** @type {string} */ id) => {
      state = { ...state, tasks: state.tasks.filter((row) => row.id !== id) };
      return state;
    },
  };
  const g = /** @type {Record<string, unknown>} */ (globalThis);
  g.__desktop = async (/** @type {string} */ method, /** @type {unknown[]} */ args) => {
    calls.push(method);
    return { ok: true, value: api[method](.../** @type {never[]} */ (args)) };
  };
  g.__desktopListen = (/** @type {string} */ name, /** @type {(value: unknown) => void} */ fn) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name)?.add(fn);
  };
  g.__desktopUnlisten = (/** @type {string} */ name, /** @type {(value: unknown) => void} */ fn) => listeners.get(name)?.delete(fn);
  return {
    calls,
    /** @param {TasksState} value */
    push(value) {
      state = value;
      for (const fn of listeners.get("tasks") ?? []) fn(value);
    },
    /** @param {string} name @param {unknown} value */
    emit(name, value) {
      for (const fn of listeners.get(name) ?? []) fn(value);
    },
  };
};

const backendFake = fake();

registerStorageAdapter("carlos", DeviceAdapter);
const models = { task: task.schema, project: project.schema, duty: duty.schema, today: today.schema, contact: contact.schema, call: call.schema };
const db = createAdapter("carlos", { name: "test:device", models, isDefaultAdapter: true });
await db.init();
configureModel({ request: storeRequest(createStore({ models, databases: { carlos: db }, defaultAdapter: "carlos" })) });

test("reads the backend's tasks once, with where and order", async () => {
  const all = await task.getAll({ order: "title" });
  assert.deepEqual(all.map((row) => row.title), ["Bread", "Milk"]);
  const planned = await task.getAll({ where: { today: true } });
  assert.deepEqual(planned.map((row) => row.id), ["t2"]);
  assert.equal(await task.count(), 2);
  assert.equal(backendFake.calls.filter((call) => call === "tasks").length, 1);
});

test("an add answers the row with the backend's id", async () => {
  const added = await task.add({ title: "Eggs" });
  assert.equal(added.id, "t3");
  assert.equal(added.title, "Eggs");
  assert.deepEqual((await task.getAll({ order: "title" })).map((row) => row.title), ["Bread", "Eggs", "Milk"]);
});

test("an edit and a remove reach the backend", async () => {
  await task.edit("t1", { title: "Oat milk" });
  assert.equal((await task.get("t1"))?.title, "Oat milk");
  await task.remove("t3");
  assert.deepEqual((await task.getAll({ order: "id" })).map((row) => row.id), ["t1", "t2"]);
  assert.ok(backendFake.calls.includes("updateTask"));
  assert.ok(backendFake.calls.includes("deleteTask"));
});

test("the backend's event and an action's answer announce a sync to every model of the source", async () => {
  /** @type {string[]} */
  const heard = [];
  const stops = ["task", "project", "duty", "today"].map((model) => onChange(model, {}, (change) => heard.push(model + ":" + change.action)));
  backendFake.push({ projects: [], tasks: [taskRow({ id: "t9", title: "Only" })], duties: [], today: [{ kind: "task", id: "t9", title: "Only", time: null, done: false, project: null }], done: 0, total: 1 });
  assert.deepEqual(heard.sort(), ["duty:sync", "project:sync", "task:sync", "today:sync"]);
  assert.deepEqual((await task.getAll()).map((row) => row.id), ["t9"]);
  assert.deepEqual((await today.getAll()).map((row) => row.id), ["task:t9"]);
  heard.length = 0;
  acceptState("tasks", { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 });
  assert.equal(heard.length, 4);
  assert.equal(await task.count(), 0);
  for (const stop of stops) stop();
});

test("a read-only model refuses a write", async () => {
  await assert.rejects(() => today.add({ kind: "task", item: "x" }));
});

test("a contact added through the model gets the backend's id", async () => {
  const added = await contact.add({ name: "Ana", numbers: [{ number: "1", kind: "mobile" }] });
  assert.match(String(added.id), /^c\d+$/);
  assert.deepEqual((await contact.getAll()).map((row) => row.name), ["Ana"]);
});

test("an event carrying part of a state folds into it", async () => {
  assert.deepEqual((await call.getAll()).map((row) => row.id), ["k1"]);
  backendFake.emit("callLog", [{ id: "k2", number: "2", name: "", direction: "out", missed: false, at: 2, seconds: 5 }]);
  assert.deepEqual((await call.getAll()).map((row) => row.id), ["k2"]);
});
