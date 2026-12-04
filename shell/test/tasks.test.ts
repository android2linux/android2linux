import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { defineApp } from "@lightstart/app";
import { openServedStore } from "@lightstart/app/serve";
import { models } from "@carlos/models/index.ts";
import { stores } from "@carlos/models/stores.ts";
import { parseTask, Tasks, tasksService } from "../src/tasks.ts";
import { Args } from "../host/service.ts";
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

describe("tasks store", () => {
  it("starts empty, and brings the old tasks.json in once, kept as tasks.json.bak", async () => {
    await withStore(async (dir) => {
      const empty = new Tasks({ dir, clock: () => at(22) });
      await empty.open();
      assert.deepEqual(await empty.state(), { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 });

      for (const text of ["{ not json", "[]", "null", JSON.stringify({ projects: [1], tasks: "x", duties: {} })]) {
        writeFileSync(join(dir, "tasks.json"), text);
        const again = new Tasks({ dir, clock: () => at(22) });
        await again.open();
        assert.deepEqual(await again.state(), { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 });
      }

      writeFileSync(join(dir, "tasks.json"), JSON.stringify({
        projects: [{ id: "p1", name: "carlOS", color: "#0f766e", lock: "counts", created: 1 }],
        tasks: [{ id: "t1", title: "Ship it", project: "p1", due: "2026-11-22", time: null, today: false, done: false, doneAt: null, created: 2 }],
        duties: [{ id: "d1", title: "Water", days: [0], time: "16:00", doneOn: null, streak: 3, created: 3 }],
      }));
      const migrated = new Tasks({ dir, clock: () => at(22) });
      await migrated.open();
      const state = await migrated.state();
      assert.deepEqual(state.projects.map((project) => [project.id, project.name, project.color, project.lock]), [["p1", "carlOS", "#0f766e", "counts"]]);
      assert.deepEqual(state.tasks.map((task) => [task.id, task.project, task.created]), [["t1", "p1", 2]]);
      assert.equal(state.duties[0]?.id, "d1");
      assert.equal(existsSync(join(dir, "tasks.json")), false);
      assert.equal(existsSync(join(dir, "tasks.json.bak")), true);

      writeFileSync(join(dir, "tasks.json"), JSON.stringify({ projects: [], tasks: [{ id: "t2", title: "Twice", created: 4 }], duties: [] }));
      await new Tasks({ dir, clock: () => at(22) }).open();
      assert.equal((await migrated.state()).tasks.length, 1, "a store that holds rows brings nothing in again");
    });
  });

  it("keeps its rows in the models: another Tasks reads them back", async () => {
    await withStore(async (dir) => {
      const first = new Tasks({ dir, clock: () => at(22) });
      const project = (await first.addProject({ name: "carlOS" })).projects[0];
      assert.ok(project !== undefined);
      await first.addTask({ title: "Ship it", project: project.id, due: "2026-11-22" });
      await first.addDuty({ title: "Water", days: [0], time: "16:00" });

      const state = await new Tasks({ dir, clock: () => at(22) }).state();
      assert.equal(state.projects.length, 1);
      assert.equal(state.projects[0]?.name, "carlOS");
      assert.equal(state.tasks[0]?.title, "Ship it");
      assert.equal(state.duties[0]?.days[0], 0);
    });
  });

  it("adds, toggles and deletes a project, a task and a duty", async () => {
    await withStore(async (dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      const project = (await tasks.addProject({ name: "Taxes 2026" })).projects[0];
      assert.ok(project !== undefined);
      assert.match(project.color, /^#[0-9a-f]{6}$/);
      assert.equal(project.lock, "titles");

      const added = await tasks.addTask({ title: "Gather receipts", project: project.id });
      const task = added.tasks[0];
      assert.ok(task !== undefined);
      assert.equal(task.project, project.id);
      const ticked = await tasks.toggleTask(task.id);
      assert.equal(ticked.tasks[0]?.done, true);
      assert.ok(ticked.tasks[0]?.doneAt !== null);
      assert.equal((await tasks.deleteTask(task.id)).tasks.length, 0);

      const duty = (await tasks.addDuty({ title: "Stretch", days: [0, 1, 2], time: "08:00" })).duties[0];
      assert.ok(duty !== undefined);
      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 1);
      assert.equal((await tasks.deleteDuty(duty.id)).duties.length, 0);

      await tasks.addTask({ title: "In a project", project: project.id });
      const removed = await tasks.deleteProject(project.id);
      assert.equal(removed.projects.length, 0);
      assert.equal(removed.tasks[0]?.project, null);
    });
  });

  it("lists Today untimed in creation order, then timed by time, with the counts", async () => {
    await withStore(async (dir) => {
      let now = at(22, 12, 0);
      const tasks = new Tasks({ dir, clock: () => now });
      await tasks.addTask({ title: "First", due: "2026-11-22" });
      now = at(22, 12, 1);
      await tasks.addTask({ title: "Second", today: true });
      now = at(22, 12, 2);
      await tasks.addDuty({ title: "Evening", days: [0], time: "20:00" });
      now = at(22, 12, 3);
      await tasks.addTask({ title: "Morning", due: "2026-11-22", time: "09:00" });

      const state = await tasks.state();
      assert.deepEqual(
        state.today.map((item) => [item.title, item.time, item.kind]),
        [
          ["First", null, "task"],
          ["Second", null, "task"],
          ["Morning", "09:00", "task"],
          ["Evening", "20:00", "duty"],
        ],
      );
      assert.equal(state.total, 4);
      assert.equal(state.done, 0);

      const id = state.today[0]?.id;
      assert.ok(id !== undefined);
      const ticked = await tasks.toggleTask(id);
      assert.equal(ticked.done, 1);
      assert.equal(ticked.total, 4);
    });
  });

  it("puts overdue open tasks in Today but not overdue done ones", async () => {
    await withStore(async (dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      await tasks.addTask({ title: "Late", due: "2026-11-20" });
      await tasks.addTask({ title: "Finished late", due: "2026-11-20" });
      await tasks.addTask({ title: "Today", due: "2026-11-22" });
      await tasks.addTask({ title: "Later", due: "2026-11-25" });
      const done = (await tasks.state()).tasks.find((task) => task.title === "Finished late");
      assert.ok(done !== undefined);
      await tasks.toggleTask(done.id);

      assert.deepEqual(
        (await tasks.state()).today.map((item) => item.title),
        ["Late", "Today"],
      );
    });
  });

  it("shows a duty only on the weekdays it is due", async () => {
    await withStore(async (dir) => {
      let now = at(22);
      const tasks = new Tasks({ dir, clock: () => now });
      await tasks.addDuty({ title: "Mon Wed Fri", days: [1, 3, 5] });
      assert.equal((await tasks.state()).today.some((item) => item.kind === "duty"), false);

      now = at(23);
      assert.deepEqual(
        (await tasks.state()).today.filter((item) => item.kind === "duty").map((item) => item.title),
        ["Mon Wed Fri"],
      );

      now = at(24);
      assert.equal((await tasks.state()).today.some((item) => item.kind === "duty"), false);
    });
  });

  it("counts the streak of due days and resets it after a missed one", async () => {
    await withStore(async (dir) => {
      let now = at(20);
      const tasks = new Tasks({ dir, clock: () => now });
      const duty = (await tasks.addDuty({ title: "Read" })).duties[0];
      assert.ok(duty !== undefined);

      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 1);
      now = at(21);
      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 2);

      now = at(22);
      assert.equal((await tasks.state()).duties[0]?.doneOn, "2026-11-21");
      assert.equal((await tasks.state()).duties[0]?.streak, 2);

      now = at(23);
      assert.equal((await tasks.state()).duties[0]?.streak, 0);
      assert.equal((await tasks.toggleDuty(duty.id)).duties[0]?.streak, 1);
    });
  });

  it("reminds once a day, again after a snooze, and only within ten minutes", async () => {
    await withStore(async (dir) => {
      let now = at(22, 16, 5);
      const sent: ReminderEvent[] = [];
      const tasks = new Tasks({ dir, clock: () => now, emitReminder: (reminder) => sent.push(reminder) });
      const duty = (await tasks.addDuty({ title: "Water", days: [0], time: "16:00" })).duties[0];
      assert.ok(duty !== undefined);
      await tasks.addTask({ title: "Old", due: "2026-11-22", time: "15:00" });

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
      assert.equal((await tasks.addTask({ title: "   " })).tasks.length, 0);
      assert.equal((await tasks.addTask({ title: 5 })).tasks.length, 0);
      assert.equal((await tasks.addProject({ name: "" })).projects.length, 0);
      assert.equal((await tasks.addDuty({ title: "" })).duties.length, 0);

      const long = (await tasks.addTask({ title: "x".repeat(300), due: "2026-13-40", time: "25:00" })).tasks[0];
      assert.ok(long !== undefined);
      assert.equal(long.title.length, 200);
      assert.equal(long.due, null);
      assert.equal(long.time, null);

      const project = (await tasks.addProject({ name: "p".repeat(100), color: "red", lock: "everything" })).projects[0];
      assert.ok(project !== undefined);
      assert.equal(project.name.length, 60);
      assert.match(project.color, /^#[0-9a-f]{6}$/);
      assert.equal(project.lock, "titles");

      const duty = (await tasks.addDuty({ title: "Days", days: [-1, 9, 1.5, 3] })).duties[0];
      assert.ok(duty !== undefined);
      assert.deepEqual(duty.days, [3]);
      assert.deepEqual((await tasks.addDuty({ title: "Every day" })).duties[1]?.days, [0, 1, 2, 3, 4, 5, 6]);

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
      const project = (await tasks.addProject({ name: "Inbox-ish" })).projects[0];
      assert.ok(project !== undefined);
      const state = await tasks.addTaskFromText("call the bank tomorrow at 16", project.id);
      assert.equal(state.tasks[0]?.title, "Call the bank");
      assert.equal(state.tasks[0]?.due, "2026-11-23");
      assert.equal(state.tasks[0]?.time, "16:00");
      assert.equal(state.tasks[0]?.project, project.id);
    });
  });
});

describe("tasks service", () => {
  it("answers its name, methods, events, and a call reaches the module", async () => {
    await withStore(async (dir) => {
      const service = tasksService(new Tasks({ dir, clock: () => at(22) }));
      assert.equal(service.name, "tasks");
      assert.deepEqual(service.methods.map((entry) => entry.name), [
        "tasks",
        "addTask",
        "addTaskFromText",
        "updateTask",
        "toggleTask",
        "deleteTask",
        "addProject",
        "updateProject",
        "deleteProject",
        "addDuty",
        "updateDuty",
        "toggleDuty",
        "deleteDuty",
        "snooze",
      ]);
      assert.deepEqual(service.events, ["tasks", "reminder"]);
      const state = await service.methods[1]?.invoke(new Args([{ title: "From service" }]));
      const tasks = (state as { tasks: { title: string }[] }).tasks;
      assert.equal(tasks[0]?.title, "From service");
    });
  });
});
