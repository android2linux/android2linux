/**
 * @file Tasks: the person's projects, their tasks and the duties that come back, kept as carlOS's
 * `project`, `task` and `duty` models (their rules on a write are the models' own hooks). This adds
 * what is not a row: a task read from a phrase, a duty's run of days, Today's list, and the duties
 * and timed tasks whose time has come, as reminders once a day (or again after a snooze). The old
 * `tasks.json` is brought into the models once. The clock is a field, so tests run at a fixed now.
 */
import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import dutyModel from "@carlos/models/duty.ts";
import projectModel from "@carlos/models/project.ts";
import taskModel from "@carlos/models/task.ts";
import { dateOf, dueOf, minutesOf, minutesOfTime, onToday, parseTask, runBroken, timeOf, timeValue, todayItems, toggledDuty } from "@carlos/models/tasks-rules.ts";
import type { Duty, Project, ReminderEvent, Task, TasksState } from "../contract.ts";
import { recordOf } from "../host/check.ts";
import { readJson } from "../host/json-file.ts";
import { defineService, method, type Service } from "../host/service.ts";

/** The colours a project takes when the page gives none: eight that stay apart on Start. */
const COLORS = ["#4f46e5", "#0f766e", "#c2410c", "#475569", "#be185d", "#0369a1", "#4d7c0f", "#7c3aed"];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export interface TasksOptions {
  /** The directory the old `tasks.json` lives in. */
  dir: string;
  clock?: () => number;
  emitTasks?: (state: TasksState) => void;
  emitReminder?: (reminder: ReminderEvent) => void;
}

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

const clipped = (value: unknown, limit: number): string =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

const numberOr = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const colorOf = (value: unknown, fallback: string): string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;

const lockOf = (value: unknown): Project["lock"] =>
  value === "titles" || value === "counts" || value === "hidden" ? value : "titles";

const isLock = (value: unknown): value is Project["lock"] =>
  value === "titles" || value === "counts" || value === "hidden";

const daysOf = (value: unknown, fallback: number[]): number[] => {
  if (!Array.isArray(value)) return [...fallback];
  const days = new Set<number>();
  for (const item of value) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 0 && item <= 6) days.add(item);
  }
  return [...days].sort((left, right) => left - right);
};

const projectOf = (value: unknown, index: number): Project | null => {
  const item = recordOf(value);
  if (item === null) return null;
  const id = textOf(item["id"]);
  const name = clipped(item["name"], 60);
  if (id.length === 0 || name.length === 0) return null;
  return {
    id,
    name,
    color: colorOf(item["color"], COLORS[index % COLORS.length] ?? COLORS[0]),
    lock: lockOf(item["lock"]),
    created: numberOr(item["created"], 0),
  };
};

const taskOf = (value: unknown): Task | null => {
  const item = recordOf(value);
  if (item === null) return null;
  const id = textOf(item["id"]);
  const title = clipped(item["title"], 200);
  if (id.length === 0 || title.length === 0) return null;
  return {
    id,
    title,
    project: typeof item["project"] === "string" ? item["project"] : null,
    due: dueOf(item["due"]),
    time: timeValue(item["time"]),
    today: item["today"] === true,
    done: item["done"] === true,
    doneAt: typeof item["doneAt"] === "number" && Number.isFinite(item["doneAt"]) ? item["doneAt"] : null,
    created: numberOr(item["created"], 0),
  };
};

const dutyOf = (value: unknown): Duty | null => {
  const item = recordOf(value);
  if (item === null) return null;
  const id = textOf(item["id"]);
  const title = clipped(item["title"], 200);
  if (id.length === 0 || title.length === 0) return null;
  return {
    id,
    title,
    days: daysOf(item["days"], ALL_DAYS),
    time: timeValue(item["time"]),
    doneOn: dueOf(item["doneOn"]),
    streak: typeof item["streak"] === "number" && Number.isInteger(item["streak"]) && item["streak"] >= 0 ? item["streak"] : 0,
    created: numberOr(item["created"], 0),
  };
};

export { parseTask };
export type { ParsedTask } from "@carlos/models/tasks-rules.ts";

export class Tasks {
  dir: string;
  clock: () => number;
  private emitTasks: ((state: TasksState) => void) | null;
  private emitReminder: ((reminder: ReminderEvent) => void) | null;
  /** The day each reminder was last sent, so each fires once a day. */
  private reminded: Map<string, string>;
  /** Reminders the person snoozed: the time to send them again. */
  private snoozes: Map<string, number>;
  private timer: ReturnType<typeof setInterval> | null;

  constructor(options: TasksOptions) {
    this.dir = options.dir;
    this.clock = options.clock ?? (() => Date.now());
    this.emitTasks = options.emitTasks ?? null;
    this.emitReminder = options.emitReminder ?? null;
    this.reminded = new Map();
    this.snoozes = new Map();
    this.timer = null;
  }

  private file(): string {
    return join(this.dir, "tasks.json");
  }

  /**
   * Bring the old `tasks.json` into the models once: when no project, task or duty is stored yet,
   * its rows are added as they are (ids and times kept) and the file is kept as `tasks.json.bak`.
   */
  async open(): Promise<void> {
    if (!existsSync(this.file())) return;
    const stored = (await projectModel.count()) + (await taskModel.count()) + (await dutyModel.count());
    if (stored === 0) {
      const value = recordOf(readJson(this.file()));
      if (value !== null) {
        const projects: unknown[] = Array.isArray(value["projects"]) ? value["projects"] : [];
        const tasks: unknown[] = Array.isArray(value["tasks"]) ? value["tasks"] : [];
        const duties: unknown[] = Array.isArray(value["duties"]) ? value["duties"] : [];
        for (let index = 0; index < projects.length; index += 1) {
          const project = projectOf(projects[index], index);
          if (project !== null) await projectModel.add({ id: project.id, name: project.name, color: project.color, lock: project.lock, created: project.created });
        }
        for (const item of tasks) {
          const task = taskOf(item);
          if (task !== null) await taskModel.add({ id: task.id, title: task.title, project: task.project, due: task.due, time: task.time, today: task.today, done: task.done, doneAt: task.doneAt, created: task.created });
        }
        for (const item of duties) {
          const duty = dutyOf(item);
          if (duty !== null) await dutyModel.add({ id: duty.id, title: duty.title, days: [...duty.days], time: duty.time, doneOn: duty.doneOn, streak: duty.streak, created: duty.created });
        }
      }
    }
    try {
      renameSync(this.file(), this.file() + ".bak");
    } catch {
      // Left where it is: the models already hold its rows, so the next start only tries again.
    }
  }

  /** The stored rows, as the contract shapes them. */
  private async rows(): Promise<{ projects: Project[]; tasks: Task[]; duties: Duty[] }> {
    const projects: Project[] = [];
    const tasks: Task[] = [];
    const duties: Duty[] = [];
    const projectRows = await projectModel.getAll({ order: [{ field: "created", direction: "asc" }] });
    for (let index = 0; index < projectRows.length; index += 1) {
      const project = projectOf(projectRows[index], index);
      if (project !== null) projects.push(project);
    }
    for (const row of await taskModel.getAll({ order: [{ field: "created", direction: "asc" }] })) {
      const task = taskOf(row);
      if (task !== null) tasks.push(task);
    }
    for (const row of await dutyModel.getAll({ order: [{ field: "created", direction: "asc" }] })) {
      const duty = dutyOf(row);
      if (duty !== null) duties.push(duty);
    }
    return { projects, tasks, duties };
  }

  private async projectId(value: unknown): Promise<string | null> {
    if (typeof value !== "string" || value.length === 0) return null;
    return (await projectModel.exists({ id: value })) ? value : null;
  }

  /** A missed due day drops the run to zero. */
  private async normalize(duties: Duty[], today: string): Promise<void> {
    for (const duty of duties) {
      if (!runBroken(duty, today)) continue;
      duty.streak = 0;
      await dutyModel.edit(duty.id, { streak: 0 });
    }
  }

  async state(): Promise<TasksState> {
    const now = this.clock();
    const { projects, tasks, duties } = await this.rows();
    await this.normalize(duties, dateOf(now));
    const today = todayItems(tasks, duties, now);
    return { projects, tasks, duties, today, done: today.filter((item) => item.done).length, total: today.length };
  }

  private async emitState(): Promise<TasksState> {
    const next = await this.state();
    if (this.emitTasks !== null) this.emitTasks(next);
    return next;
  }

  async addTask(input: unknown): Promise<TasksState> {
    const value = recordOf(input) ?? {};
    const title = clipped(value["title"], 200);
    if (title.length === 0) return this.state();
    await taskModel.add({
      title,
      project: await this.projectId(value["project"]),
      due: dueOf(value["due"]),
      time: timeValue(value["time"]),
      today: value["today"] === true,
      done: false,
      doneAt: null,
      created: this.clock(),
    });
    return this.emitState();
  }

  async updateTask(id: unknown, patch: unknown): Promise<TasksState> {
    if (typeof id !== "string" || !(await taskModel.exists({ id }))) return this.state();
    const value = recordOf(patch);
    const changes: Record<string, unknown> = {};
    if (value !== null) {
      if ("title" in value) {
        const title = clipped(value["title"], 200);
        if (title.length > 0) changes["title"] = title;
      }
      if ("project" in value) changes["project"] = await this.projectId(value["project"]);
      if ("due" in value) changes["due"] = dueOf(value["due"]);
      if ("time" in value) changes["time"] = timeValue(value["time"]);
      if ("today" in value && typeof value["today"] === "boolean") changes["today"] = value["today"];
    }
    if (Object.keys(changes).length > 0) await taskModel.edit(id, changes);
    return this.emitState();
  }

  async toggleTask(id: unknown): Promise<TasksState> {
    const task = typeof id === "string" ? taskOf(await taskModel.get(id)) : null;
    if (task === null) return this.state();
    const done = !task.done;
    await taskModel.edit(task.id, { done, doneAt: done ? this.clock() : null });
    return this.emitState();
  }

  async deleteTask(id: unknown): Promise<TasksState> {
    if (typeof id !== "string" || !(await taskModel.exists({ id }))) return this.state();
    await taskModel.remove(id);
    return this.emitState();
  }

  async addProject(input: unknown): Promise<TasksState> {
    const value = recordOf(input) ?? {};
    const name = clipped(value["name"], 60);
    if (name.length === 0) return this.state();
    await projectModel.add({ name, color: colorOf(value["color"], ""), lock: lockOf(value["lock"]), created: this.clock() });
    return this.emitState();
  }

  async updateProject(id: unknown, patch: unknown): Promise<TasksState> {
    if (typeof id !== "string" || !(await projectModel.exists({ id }))) return this.state();
    const value = recordOf(patch);
    const changes: Record<string, unknown> = {};
    if (value !== null) {
      if ("name" in value) {
        const name = clipped(value["name"], 60);
        if (name.length > 0) changes["name"] = name;
      }
      if ("color" in value && typeof value["color"] === "string" && /^#[0-9a-f]{6}$/i.test(value["color"])) {
        changes["color"] = value["color"].toLowerCase();
      }
      if ("lock" in value && isLock(value["lock"])) changes["lock"] = value["lock"];
    }
    if (Object.keys(changes).length > 0) await projectModel.edit(id, changes);
    return this.emitState();
  }

  /** The project goes; its tasks stay, with no project (the project model's own rule). */
  async deleteProject(id: unknown): Promise<TasksState> {
    if (typeof id !== "string" || !(await projectModel.exists({ id }))) return this.state();
    await projectModel.remove(id);
    return this.emitState();
  }

  async addDuty(input: unknown): Promise<TasksState> {
    const value = recordOf(input) ?? {};
    const title = clipped(value["title"], 200);
    if (title.length === 0) return this.state();
    await dutyModel.add({ title, days: daysOf(value["days"], ALL_DAYS), time: timeValue(value["time"]), doneOn: null, streak: 0, created: this.clock() });
    return this.emitState();
  }

  async updateDuty(id: unknown, patch: unknown): Promise<TasksState> {
    const duty = typeof id === "string" ? dutyOf(await dutyModel.get(id)) : null;
    if (duty === null) return this.state();
    const value = recordOf(patch);
    const changes: Record<string, unknown> = {};
    if (value !== null) {
      if ("title" in value) {
        const title = clipped(value["title"], 200);
        if (title.length > 0) changes["title"] = title;
      }
      if ("days" in value) changes["days"] = daysOf(value["days"], duty.days);
      if ("time" in value) changes["time"] = timeValue(value["time"]);
    }
    if (Object.keys(changes).length > 0) await dutyModel.edit(duty.id, changes);
    return this.emitState();
  }

  /** Done today, or undone: the run grows when the last due day was done too, and shrinks back. */
  async toggleDuty(id: unknown): Promise<TasksState> {
    const duty = typeof id === "string" ? dutyOf(await dutyModel.get(id)) : null;
    if (duty === null) return this.state();
    await dutyModel.edit(duty.id, toggledDuty(duty, dateOf(this.clock())));
    return this.emitState();
  }

  async deleteDuty(id: unknown): Promise<TasksState> {
    if (typeof id !== "string" || !(await dutyModel.exists({ id }))) return this.state();
    await dutyModel.remove(id);
    return this.emitState();
  }

  /** Read the day, the time and the title from a phrase and add it as a task. */
  async addTaskFromText(text: unknown, project: unknown): Promise<TasksState> {
    const parsed = parseTask(textOf(text), this.clock());
    return this.addTask({
      title: parsed.title,
      project: await this.projectId(project),
      due: parsed.due,
      time: parsed.time,
      today: parsed.today,
    });
  }

  /** A duty due today or a task due today or overdue, as the reminder it would be; null otherwise. */
  private async reminderItem(kind: string, id: string, now: number): Promise<ReminderEvent | null> {
    const today = dateOf(now);
    if (kind === "task") {
      const task = taskOf(await taskModel.get(id));
      if (task === null || task.done || !onToday(task, today)) return null;
      return { kind: "task", id: task.id, title: task.title, time: task.time ?? timeOf(now) };
    }
    if (kind === "duty") {
      const duty = dutyOf(await dutyModel.get(id));
      if (duty === null || duty.doneOn === today || !duty.days.includes(new Date(now).getDay())) return null;
      return { kind: "duty", id: duty.id, title: duty.title, time: duty.time ?? timeOf(now) };
    }
    return null;
  }

  async snooze(kind: unknown, id: unknown, minutes: unknown): Promise<boolean> {
    if (kind !== "task" && kind !== "duty") return false;
    if (typeof id !== "string") return false;
    if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes < 0) return false;
    const now = this.clock();
    if ((await this.reminderItem(kind, id, now)) === null) return false;
    this.snoozes.set(kind + ":" + id, now + Math.min(minutes, 10080) * 60000);
    return true;
  }

  /** Send the reminders due now: snoozed ones, then the day's first time for each duty or task. */
  async checkReminders(): Promise<ReminderEvent[]> {
    const now = this.clock();
    const today = dateOf(now);
    const nowMinutes = minutesOf(now);
    const sent: ReminderEvent[] = [];
    const send = (reminder: ReminderEvent): void => {
      sent.push(reminder);
      if (this.emitReminder !== null) this.emitReminder(reminder);
    };

    for (const [key, at] of [...this.snoozes]) {
      if (at > now) continue;
      this.snoozes.delete(key);
      const colon = key.indexOf(":");
      const reminder = await this.reminderItem(key.slice(0, colon), key.slice(colon + 1), now);
      if (reminder === null) continue;
      this.reminded.set(key, today);
      send(reminder);
    }

    const { tasks, duties } = await this.rows();
    await this.normalize(duties, today);
    const candidates: ReminderEvent[] = [];
    const weekday = new Date(now).getDay();
    for (const duty of duties) {
      if (!duty.days.includes(weekday) || duty.doneOn === today || duty.time === null) continue;
      candidates.push({ kind: "duty", id: duty.id, title: duty.title, time: duty.time });
    }
    for (const task of tasks) {
      if (task.done || !onToday(task, today) || task.time === null) continue;
      candidates.push({ kind: "task", id: task.id, title: task.title, time: task.time });
    }
    for (const reminder of candidates) {
      const at = minutesOfTime(reminder.time);
      if (at === null || nowMinutes < at || nowMinutes - at > 10) continue;
      const key = reminder.kind + ":" + reminder.id;
      if (this.reminded.get(key) === today) continue;
      this.reminded.set(key, today);
      send(reminder);
    }
    return sent;
  }

  /** Remind right away, then every 30 seconds. */
  start(): void {
    if (this.timer !== null) return;
    void this.checkReminders();
    this.timer = setInterval(() => void this.checkReminders(), 30000);
  }

  stop(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }
}

export const tasksService = (tasks: Tasks): Service =>
  defineService({
    name: "tasks",
    methods: [
      method("tasks", [], () => tasks.state()),
      method("addTask", ["value"], (args) => tasks.addTask(args.value(0))),
      method("addTaskFromText", ["string", "value"], (args) => tasks.addTaskFromText(args.str(0), args.value(1))),
      method("updateTask", ["string", "value"], (args) => tasks.updateTask(args.str(0), args.value(1))),
      method("toggleTask", ["string"], (args) => tasks.toggleTask(args.str(0))),
      method("deleteTask", ["string"], (args) => tasks.deleteTask(args.str(0))),
      method("addProject", ["value"], (args) => tasks.addProject(args.value(0))),
      method("updateProject", ["string", "value"], (args) => tasks.updateProject(args.str(0), args.value(1))),
      method("deleteProject", ["string"], (args) => tasks.deleteProject(args.str(0))),
      method("addDuty", ["value"], (args) => tasks.addDuty(args.value(0))),
      method("updateDuty", ["string", "value"], (args) => tasks.updateDuty(args.str(0), args.value(1))),
      method("toggleDuty", ["string"], (args) => tasks.toggleDuty(args.str(0))),
      method("deleteDuty", ["string"], (args) => tasks.deleteDuty(args.str(0))),
      method("snooze", ["value", "value", "number"], (args) => tasks.snooze(args.value(0), args.value(1), args.num(2))),
    ],
    events: ["tasks", "reminder"],
  });
