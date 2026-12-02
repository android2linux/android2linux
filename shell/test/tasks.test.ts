import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { parseTask, Tasks, tasksService } from "../src/tasks.ts";
import { Args } from "../host/service.ts";
import type { ReminderEvent } from "../contract.ts";

const withStore = (run: (dir: string) => void): void => {
  const dir = mkdtempSync(join(tmpdir(), "os-tasks-"));
  try {
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const at = (day: number, hours = 12, minutes = 0): number => new Date(2026, 10, day, hours, minutes).getTime();

describe("tasks store", () => {
  it("starts empty when the file is missing, corrupt or not a store", () => {
    withStore((dir) => {
      const empty = new Tasks({ dir, clock: () => at(22) });
      assert.deepEqual(empty.state(), { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 });

      for (const text of ["{ not json", "[]", "null", JSON.stringify({ projects: [1], tasks: "x", duties: {} })]) {
        writeFileSync(join(dir, "tasks.json"), text);
        const again = new Tasks({ dir, clock: () => at(22) });
        assert.deepEqual(again.state(), { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 });
      }
    });
  });

  it("writes atomically and reads the store back", () => {
    withStore((dir) => {
      const first = new Tasks({ dir, clock: () => at(22) });
      const project = first.addProject({ name: "carlOS" }).projects[0];
      assert.ok(project !== undefined);
      first.addTask({ title: "Ship it", project: project.id, due: "2026-11-22" });
      first.addDuty({ title: "Water", days: [0], time: "16:00" });
      assert.equal(existsSync(join(dir, "tasks.json.tmp")), false);

      const second = new Tasks({ dir, clock: () => at(22) });
      const state = second.state();
      assert.equal(state.projects.length, 1);
      assert.equal(state.projects[0]?.name, "carlOS");
      assert.equal(state.tasks[0]?.title, "Ship it");
      assert.equal(state.duties[0]?.days[0], 0);
    });
  });

  it("adds, toggles and deletes a project, a task and a duty", () => {
    withStore((dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      const project = tasks.addProject({ name: "Taxes 2026" }).projects[0];
      assert.ok(project !== undefined);
      assert.match(project.color, /^#[0-9a-f]{6}$/);
      assert.equal(project.lock, "titles");

      const added = tasks.addTask({ title: "Gather receipts", project: project.id });
      const task = added.tasks[0];
      assert.ok(task !== undefined);
      assert.equal(task.project, project.id);
      const ticked = tasks.toggleTask(task.id);
      assert.equal(ticked.tasks[0]?.done, true);
      assert.ok(ticked.tasks[0]?.doneAt !== null);
      assert.equal(tasks.deleteTask(task.id).tasks.length, 0);

      const duty = tasks.addDuty({ title: "Stretch", days: [0, 1, 2], time: "08:00" }).duties[0];
      assert.ok(duty !== undefined);
      assert.equal(tasks.toggleDuty(duty.id).duties[0]?.streak, 1);
      assert.equal(tasks.deleteDuty(duty.id).duties.length, 0);

      tasks.addTask({ title: "In a project", project: project.id });
      const removed = tasks.deleteProject(project.id);
      assert.equal(removed.projects.length, 0);
      assert.equal(removed.tasks[0]?.project, null);
    });
  });

  it("lists Today untimed in creation order, then timed by time, with the counts", () => {
    withStore((dir) => {
      let now = at(22, 12, 0);
      const tasks = new Tasks({ dir, clock: () => now });
      tasks.addTask({ title: "First", due: "2026-11-22" });
      now = at(22, 12, 1);
      tasks.addTask({ title: "Second", today: true });
      now = at(22, 12, 2);
      tasks.addDuty({ title: "Evening", days: [0], time: "20:00" });
      now = at(22, 12, 3);
      tasks.addTask({ title: "Morning", due: "2026-11-22", time: "09:00" });

      const state = tasks.state();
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
      const ticked = tasks.toggleTask(id);
      assert.equal(ticked.done, 1);
      assert.equal(ticked.total, 4);
    });
  });

  it("puts overdue open tasks in Today but not overdue done ones", () => {
    withStore((dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      tasks.addTask({ title: "Late", due: "2026-11-20" });
      tasks.addTask({ title: "Finished late", due: "2026-11-20" });
      tasks.addTask({ title: "Today", due: "2026-11-22" });
      tasks.addTask({ title: "Later", due: "2026-11-25" });
      const done = tasks.state().tasks.find((task) => task.title === "Finished late");
      assert.ok(done !== undefined);
      tasks.toggleTask(done.id);

      assert.deepEqual(
        tasks.state().today.map((item) => item.title),
        ["Late", "Today"],
      );
    });
  });

  it("shows a duty only on the weekdays it is due", () => {
    withStore((dir) => {
      let now = at(22);
      const tasks = new Tasks({ dir, clock: () => now });
      tasks.addDuty({ title: "Mon Wed Fri", days: [1, 3, 5] });
      assert.equal(tasks.state().today.some((item) => item.kind === "duty"), false);

      now = at(23);
      assert.deepEqual(
        tasks.state().today.filter((item) => item.kind === "duty").map((item) => item.title),
        ["Mon Wed Fri"],
      );

      now = at(24);
      assert.equal(tasks.state().today.some((item) => item.kind === "duty"), false);
    });
  });

  it("counts the streak of due days and resets it after a missed one", () => {
    withStore((dir) => {
      let now = at(20);
      const tasks = new Tasks({ dir, clock: () => now });
      const duty = tasks.addDuty({ title: "Read" }).duties[0];
      assert.ok(duty !== undefined);

      assert.equal(tasks.toggleDuty(duty.id).duties[0]?.streak, 1);
      now = at(21);
      assert.equal(tasks.toggleDuty(duty.id).duties[0]?.streak, 2);

      now = at(22);
      assert.equal(tasks.state().duties[0]?.doneOn, "2026-11-21");
      assert.equal(tasks.state().duties[0]?.streak, 2);

      now = at(23);
      assert.equal(tasks.state().duties[0]?.streak, 0);
      assert.equal(tasks.toggleDuty(duty.id).duties[0]?.streak, 1);
    });
  });

  it("reminds once a day, again after a snooze, and only within ten minutes", () => {
    withStore((dir) => {
      let now = at(22, 16, 5);
      const sent: ReminderEvent[] = [];
      const tasks = new Tasks({ dir, clock: () => now, emitReminder: (reminder) => sent.push(reminder) });
      const duty = tasks.addDuty({ title: "Water", days: [0], time: "16:00" }).duties[0];
      assert.ok(duty !== undefined);
      tasks.addTask({ title: "Old", due: "2026-11-22", time: "15:00" });

      assert.deepEqual(tasks.checkReminders().map((reminder) => reminder.title), ["Water"]);
      assert.equal(sent.length, 1);
      assert.equal(tasks.checkReminders().length, 0);

      assert.equal(tasks.snooze("duty", duty.id, 10), true);
      now = at(22, 16, 14);
      assert.equal(tasks.checkReminders().length, 0);
      now = at(22, 16, 16);
      assert.deepEqual(tasks.checkReminders().map((reminder) => reminder.title), ["Water"]);
      assert.equal(tasks.checkReminders().length, 0);
    });
  });

  it("refuses bad input and clips what it keeps", () => {
    withStore((dir) => {
      const tasks = new Tasks({ dir, clock: () => at(22) });
      assert.equal(tasks.addTask({ title: "   " }).tasks.length, 0);
      assert.equal(tasks.addTask({ title: 5 }).tasks.length, 0);
      assert.equal(tasks.addProject({ name: "" }).projects.length, 0);
      assert.equal(tasks.addDuty({ title: "" }).duties.length, 0);

      const long = tasks.addTask({ title: "x".repeat(300), due: "2026-13-40", time: "25:00" }).tasks[0];
      assert.ok(long !== undefined);
      assert.equal(long.title.length, 200);
      assert.equal(long.due, null);
      assert.equal(long.time, null);

      const project = tasks.addProject({ name: "p".repeat(100), color: "red", lock: "everything" }).projects[0];
      assert.ok(project !== undefined);
      assert.equal(project.name.length, 60);
      assert.match(project.color, /^#[0-9a-f]{6}$/);
      assert.equal(project.lock, "titles");

      const duty = tasks.addDuty({ title: "Days", days: [-1, 9, 1.5, 3] }).duties[0];
      assert.ok(duty !== undefined);
      assert.deepEqual(duty.days, [3]);
      assert.deepEqual(tasks.addDuty({ title: "Every day" }).duties[1]?.days, [0, 1, 2, 3, 4, 5, 6]);

      assert.equal(tasks.snooze("nope", duty.id, 5), false);
      assert.equal(tasks.snooze("duty", duty.id, Number.NaN), false);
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

  it("puts a parsed phrase into the store", () => {
    withStore((dir) => {
      const tasks = new Tasks({ dir, clock: () => now });
      const project = tasks.addProject({ name: "Inbox-ish" }).projects[0];
      assert.ok(project !== undefined);
      const state = tasks.addTaskFromText("call the bank tomorrow at 16", project.id);
      assert.equal(state.tasks[0]?.title, "Call the bank");
      assert.equal(state.tasks[0]?.due, "2026-11-23");
      assert.equal(state.tasks[0]?.time, "16:00");
      assert.equal(state.tasks[0]?.project, project.id);
    });
  });
});

describe("tasks service", () => {
  it("answers its name, methods, events, and a call reaches the module", async () => {
    const dir = mkdtempSync(join(tmpdir(), "os-tasks-"));
    try {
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
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
