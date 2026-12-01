import assert from "node:assert/strict";
import test from "node:test";
import { daysWords, nextOf, openCount, planCandidates, projectSummary, tasksOf, timeOf, todayString, tomorrowString } from "../src/lib/tasks.js";

/** @typedef {{ id: string, name: string, color: string, lock: "titles" | "counts" | "hidden", created: number }} Project */
/** @typedef {{ id: string, title: string, project: string | null, due: string | null, time: string | null, today: boolean, done: boolean, doneAt: number | null, created: number }} Task */

/** @type {Project} */
const project = { id: "p1", name: "Home", color: "#4f46e5", lock: "titles", created: 0 };

/**
 * @param {Partial<Task>} patch
 * @returns {Task}
 */
const task = (patch) => ({ id: "t1", title: "Task", project: "p1", due: null, time: null, today: false, done: false, doneAt: null, created: 0, ...patch });

test("todayString and tomorrowString use local dates", () => {
  const now = new Date(2026, 0, 31, 12, 0);
  assert.equal(todayString(now), "2026-01-31");
  assert.equal(tomorrowString(now), "2026-02-01");
});

test("daysWords names every day, weekdays and a list", () => {
  assert.equal(daysWords([0, 1, 2, 3, 4, 5, 6]), "every day");
  assert.equal(daysWords([1, 2, 3, 4, 5]), "weekdays");
  assert.equal(daysWords([6, 3, 1, 3]), "Mon, Wed, Sat");
  assert.equal(daysWords(null), "");
});

test("timeOf keeps a time and drops the rest", () => {
  assert.equal(timeOf("09:30"), "09:30");
  assert.equal(timeOf(null), null);
  assert.equal(timeOf(undefined), null);
});

test("a project counts its open tasks and names the next", () => {
  const items = [task({ id: "a", done: true }), task({ id: "b", title: "Second" }), task({ id: "c", project: null })];
  assert.equal(tasksOf(items, "p1").length, 2);
  assert.equal(openCount(items, "p1"), 1);
  assert.equal(nextOf(items, "p1"), "Second");
  assert.equal(nextOf(items, "missing"), "");
});

test("projectSummary carries the colour, lock and open count", () => {
  assert.deepEqual(projectSummary(project, [task({})]), { id: "p1", name: "Home", color: "#4f46e5", lock: "titles", open: 1, openCount: 1 });
});

test("planCandidates are open project tasks not planned for today", () => {
  const today = "2026-05-12";
  const items = [
    task({ id: "a" }),
    task({ id: "b", today: true }),
    task({ id: "c", due: today }),
    task({ id: "d", done: true }),
    task({ id: "e", project: null }),
  ];
  assert.deepEqual(planCandidates(items, today).map((item) => item.id), ["a"]);
});
