import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { defineApp } from "@lightstart/app";
import { openServedStore } from "@lightstart/app/serve";
import dutyModel from "@carlos/models/duty.ts";
import { models } from "@carlos/models/index.ts";
import projectModel from "@carlos/models/project.ts";
import { stores } from "@carlos/models/stores.ts";
import taskModel from "@carlos/models/task.ts";
import { todayItems, type TodayDuty } from "@carlos/models/tasks-rules.ts";
import { parseTask, Tasks, tasksService } from "../src/tasks.ts";
import type { ReminderEvent } from "../contract.ts";

/** A folder for the old file, and carlOS's models in memory, for one case. */
const withStore = async (run: (dir: string) => Promise<void>): Promise<void> => {
  const dir = mkdtempSync(join(tmpdir(), "os-tasks-"));
  const store = await openServedStore({ app: defineApp({ name: "tasks-test", host: "web", stores }), models, memoryOnly: true });
  try {
    await run(dir);
  } finally {
    await store.close();
    rmSync(dir, { recursive: true, force: true });
  }
};

const at = (day: number, hours = 12, minutes = 0): number => new Date(2026, 10, day, hours, minutes).getTime();

const dutiesOf = async (): Promise<TodayDuty[]> => (await dutyModel.getAll({})) as unknown as TodayDuty[];

describe("tasks store", () => {
  it("starts empty, and brings the old tasks.json in once, kept as tasks.json.bak", async () => {
    await withStore(async (dir) => {
      const empty = new Tasks({ dir, clock: () => at(22) });
      await empty.open();
      assert.deepEqual([await projectModel.count(), await taskModel.count(), await dutyModel.count()], [0, 0, 0]);

      for (const text of ["{ not json", "[]", "null", JSON.stringify({ projects: [1], tasks: "x", duties: {} })]) {
        writeFileSync(join(dir, "tasks.json"), text);
        const again = new Tasks({ dir, clock: () => at(22) });
        await again.open();
        assert.deepEqual([await projectModel.count(), await taskModel.count(), await dutyModel.count()], [0, 0, 0]);
      }

      writeFileSync(join(dir, "tasks.json"), JSON.stringify({
        projects: [{ id: "p1", name: "carlOS", color: "#0f766e", lock: "counts", created: 1 }],
        tasks: [{ id: "t1", title: "Ship it", project: "p1", due: "2026-11-22", time: null, today: false, done: false, doneAt: null, created: 2 }],
        duties: [{ id: "d1", title: "Water", days: [0], time: "16:00", doneOn: null, streak: 3, created: 3 }],
      }));
      const migrated = new Tasks({ dir, clock: () => at(22) });
      await migrated.open();
      const projects = await projectModel.getAll({});
      const tasks = await taskModel.getAll({});
      const duties = await dutyModel.getAll({});
      assert.deepEqual(projects.map((project) => [project["id"], project["name"], project["color"], project["lock"]]), [["p1", "carlOS", "#0f766e", "counts"]]);
      assert.deepEqual(tasks.map((task) => [task["id"], task["project"], task["created"]]), [["t1", "p1", 2]]);
      assert.equal(duties[0]?.["id"], "d1");
      assert.equal(existsSync(join(dir, "tasks.json")), false);
      assert.equal(existsSync(join(dir, "tasks.json.bak")), true);

      writeFileSync(join(dir, "tasks.json"), JSON.stringify({ projects: [], tasks: [{ id: "t2", title: "Twice", created: 4 }], duties: [] }));
      await new Tasks({ dir, clock: () => at(22) }).open();
      assert.equal(await taskModel.count(), 1, "a store that holds rows brings nothing in again");
    });
  });

  it("keeps its rows in the models", async () => {
    await withStore(async () => {
      const project = await projectModel.add({ name: "carlOS" });
      await taskModel.add({ title: "Ship it", project: project.id, due: "2026-11-22" });
      await dutyModel.add({ title: "Water", days: [0], time: "16:00" });

      const projects = await projectModel.getAll({});
      const tasks = await taskModel.getAll({});
      const duties = await dutyModel.getAll({});
      assert.equal(projects.length, 1);
      assert.equal(projects[0]?.["name"], "carlOS");
      assert.equal(tasks[0]?.["title"], "Ship it");
      assert.equal((duties[0]?.["days"] as number[])[0], 0);
    });
  });

  it("adds, toggles and deletes a project, a task and a duty", async () => {
    await withStore(async (dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      const project = await projectModel.add({ name: "Taxes 2026" });
      assert.match(String(project.color), /^#[0-9a-f]{6}$/);
      assert.equal(project.lock, "titles");

      const task = await taskModel.add({ title: "Gather receipts", project: project.id });
      assert.equal(task.project, project.id);
      const ticked = await tasks.toggleTask(task.id);
      assert.equal(ticked.tasks[0]?.done, true);
      assert.ok(ticked.tasks[0]?.doneAt !== null);
      await taskModel.remove(task.id);
      assert.equal((await taskModel.getAll({})).length, 0);

      const duty = await dutyModel.add({ title: "Stretch", days: [0, 1, 2], time: "08:00" });
      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 1);
      await dutyModel.remove(duty.id);
      assert.equal((await dutyModel.getAll({})).length, 0);

      const inProject = await taskModel.add({ title: "In a project", project: project.id });
      await projectModel.remove(project.id);
      assert.equal((await projectModel.getAll({})).length, 0);
      assert.equal((await taskModel.get(inProject.id))?.["project"], null);
    });
  });

  it("lists Today untimed in creation order, then timed by time, with the counts", async () => {
    await withStore(async (dir) => {
      const now = at(22, 12, 0);
      const tasks = new Tasks({ dir, clock: () => now });
      await taskModel.add({ title: "First", due: "2026-11-22", created: at(22, 12, 0) });
      await taskModel.add({ title: "Second", today: true, created: at(22, 12, 1) });
      await dutyModel.add({ title: "Evening", days: [0], time: "20:00", created: at(22, 12, 2) });
      await taskModel.add({ title: "Morning", due: "2026-11-22", time: "09:00", created: at(22, 12, 3) });

      const today = todayItems(await taskModel.getAll({}), await dutiesOf(), now);
      assert.deepEqual(
        today.map((item) => [item.title, item.time, item.kind]),
        [
          ["First", null, "task"],
          ["Second", null, "task"],
          ["Morning", "09:00", "task"],
          ["Evening", "20:00", "duty"],
        ],
      );
      assert.equal(today.length, 4);
      assert.equal(today.filter((item) => item.done).length, 0);

      const id = today[0]?.id;
      assert.ok(id !== undefined);
      const ticked = await tasks.toggleTask(id);
      assert.equal(ticked.done, 1);
      assert.equal(ticked.total, 4);
    });
  });

  it("puts overdue open tasks in Today but not overdue done ones", async () => {
    await withStore(async (dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      await taskModel.add({ title: "Late", due: "2026-11-20", created: at(22, 0, 1) });
      const finished = await taskModel.add({ title: "Finished late", due: "2026-11-20", created: at(22, 0, 2) });
      await taskModel.add({ title: "Today", due: "2026-11-22", created: at(22, 0, 3) });
      await taskModel.add({ title: "Later", due: "2026-11-25", created: at(22, 0, 4) });
      await tasks.toggleTask(finished.id);

      const today = todayItems(await taskModel.getAll({}), await dutiesOf(), at(22));
      assert.deepEqual(
        today.map((item) => item.title),
        ["Late", "Today"],
      );
    });
  });

  it("shows a duty only on the weekdays it is due", async () => {
    await withStore(async () => {
      await dutyModel.add({ title: "Mon Wed Fri", days: [1, 3, 5] });
      const dutiesOn = async (now: number): Promise<string[]> =>
        todayItems(await taskModel.getAll({}), await dutiesOf(), now)
          .filter((item) => item.kind === "duty")
          .map((item) => item.title);
      assert.deepEqual(await dutiesOn(at(22)), []);
      assert.deepEqual(await dutiesOn(at(23)), ["Mon Wed Fri"]);
      assert.deepEqual(await dutiesOn(at(24)), []);
    });
  });

  it("counts the streak of due days and resets it after a missed one", async () => {
    await withStore(async (dir) => {
      let now = at(20);
      const tasks = new Tasks({ dir, clock: () => now });
      const duty = await dutyModel.add({ title: "Read" });

      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 1);
      now = at(21);
      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 2);

      now = at(22);
      await tasks.checkReminders();
      assert.equal((await dutyModel.get(duty.id))?.["doneOn"], "2026-11-21");
      assert.equal((await dutyModel.get(duty.id))?.["streak"], 2);

      now = at(23);
      await tasks.checkReminders();
      assert.equal((await dutyModel.get(duty.id))?.["streak"], 0);
      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 1);
    });
  });

  it("reminds once a day, again after a snooze, and only within ten minutes", async () => {
    await withStore(async (dir) => {
      let now = at(22, 16, 5);
      const sent: ReminderEvent[] = [];
      const tasks = new Tasks({ dir, clock: () => now, emitReminder: (reminder) => sent.push(reminder) });
      const duty = await dutyModel.add({ title: "Water", days: [0], time: "16:00" });
      await taskModel.add({ title: "Old", due: "2026-11-22", time: "15:00" });

      assert.deepEqual((await tasks.checkReminders()).map((reminder) => reminder.title), ["Water"]);
      assert.equal(sent.length, 1);
      assert.equal((await tasks.checkReminders()).length, 0);

      assert.equal(await tasks.snooze("duty", duty.id, 10), true);
      now = at(22, 16, 14);
      assert.equal((await tasks.checkReminders()).length, 0);
      now = at(22, 16, 16);
      assert.deepEqual((await tasks.checkReminders()).map((reminder) => reminder.title), ["Water"]);
      assert.equal((await tasks.checkReminders()).length, 0);
    });
  });

  it("refuses bad input and clips what it keeps", async () => {
    await withStore(async (dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      await assert.rejects(taskModel.add({ title: "   " }), /title is required/);
      await assert.rejects(taskModel.add({ title: 5 as unknown as string }), /title is required/);
      await assert.rejects(projectModel.add({ name: "" }), /name is required/);
      await assert.rejects(dutyModel.add({ title: "" }), /title is required/);

      const long = await taskModel.add({ title: "x".repeat(300) });
      assert.equal(String(long["title"]).length, 200);

      const project = await projectModel.add({ name: "p".repeat(100), color: "red" });
      assert.equal(String(project["name"]).length, 60);
      assert.match(String(project["color"]), /^#[0-9a-f]{6}$/);
      assert.equal(project["lock"], "titles");

      const duty = await dutyModel.add({ title: "Days", days: [3] });
      assert.deepEqual(duty["days"], [3]);
      const daily = await dutyModel.add({ title: "Every day" });
      assert.deepEqual(daily["days"], [0, 1, 2, 3, 4, 5, 6]);

      const odd = await taskModel.add({ title: "Odd", due: "tomorrow", time: "25:99" });
      assert.deepEqual([odd["due"], odd["time"]], [null, null], "a day or a time that is not one is none");
      const dated = await taskModel.edit(String(odd["id"]), { due: "2026-11-23", time: "16:30" });
      assert.deepEqual([dated["due"], dated["time"]], ["2026-11-23", "16:30"]);
      assert.equal((await taskModel.edit(String(odd["id"]), { time: "4pm" }))["time"], null);

      const days = await dutyModel.add({ title: "Some days", days: [3, -1, 9, 1.5, 1, 3], time: "7am" });
      assert.deepEqual([days["days"], days["time"]], [[1, 3], null], "only weekdays, once each, in order");
      assert.deepEqual((await dutyModel.edit(String(days["id"]), { days: "weekends" as unknown as number[] }))["days"], [1, 3], "days that are not a list leave them as they are");
      assert.deepEqual((await dutyModel.edit(String(days["id"]), { days: [6, 0] }))["days"], [0, 6]);

      const locked = await projectModel.add({ name: "Locked", lock: "secret" });
      assert.equal(locked["lock"], "titles", "a lock it cannot have is the titles");
      assert.equal((await projectModel.edit(String(locked["id"]), { lock: "counts" }))["lock"], "counts");
      const kept = await projectModel.edit(String(locked["id"]), { lock: "secret", color: "red" });
      assert.deepEqual([kept["lock"], kept["color"]], ["counts", locked["color"]], "a change it cannot make is left out");

      assert.equal(await tasks.snooze("nope", duty.id, 5), false);
      assert.equal(await tasks.snooze("duty", duty.id, Number.NaN), false);
    });
  });
});

describe("parseTask", () => {
  const now = at(22, 12, 0);

  const cases: [string, string, string | null, string | null, boolean][] = [
    ["call the bank tomorrow", "Call the bank", "2026-11-23", null, false],
    ["hoje lavar a louça", "Lavar a louça", "2026-11-22", null, true],
    ["Meeting at 16", "Meeting", null, "16:00", false],
    ["Pagar contas às 16h30", "Pagar contas", null, "16:30", false],
    ["Dentist 4pm", "Dentist", null, "16:00", false],
    ["Run monday at 7am", "Run", "2026-11-23", "07:00", false],
    ["segunda-feira reunião", "Reunião", "2026-11-23", null, false],
    ["call the bank tomorrow at 16:30", "Call the bank", "2026-11-23", "16:30", false],
    ["Lunch sunday 12pm", "Lunch", "2026-11-29", "12:00", false],
    ["correr amanhã às 9h", "Correr", "2026-11-23", "09:00", false],
    ["Nothing special", "Nothing special", null, null, false],
  ];

  for (const [phrase, title, due, time, today] of cases) {
    it("reads " + JSON.stringify(phrase), () => {
      assert.deepEqual(parseTask(phrase, now), { title, due, time, today });
    });
  }

  it("puts a parsed phrase into the store", async () => {
    await withStore(async (dir) => {
      const tasks = new Tasks({ dir, clock: () => now });
      const project = await projectModel.add({ name: "Inbox-ish" });
      const state = await tasks.addTaskFromText("call the bank tomorrow at 16", project.id);
      assert.equal(state.tasks[0]?.title, "Call the bank");
      assert.equal(state.tasks[0]?.due, "2026-11-23");
      assert.equal(state.tasks[0]?.time, "16:00");
      assert.equal(state.tasks[0]?.project, project.id);
    });
  });
});

describe("tasks service", () => {
  it("answers its name, methods, events", async () => {
    await withStore(async (dir) => {
      const service = tasksService(new Tasks({ dir, clock: () => at(22) }));
      assert.equal(service.name, "tasks");
      assert.deepEqual(service.methods, []);
      assert.deepEqual(service.events, ["reminder"]);
    });
  });
});
