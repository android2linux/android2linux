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
import { ALL_DAYS, PROJECT_COLORS, clipped, daysOf, isLock } from "@carlos/models/rules.ts";
import { dateOf, dueOf, minutesOf, minutesOfTime, onToday, parseTask, runBroken, timeOf, timeValue, todayItems, toggledDuty } from "@carlos/models/tasks-rules.ts";
import type { Duty, Project, ReminderEvent, Task, TasksState } from "../contract.ts";
import { recordOf } from "../host/check.ts";
import { readJson } from "../host/json-file.ts";
import { defineService, type Service } from "../host/service.ts";

export interface TasksOptions {
  /** The directory the old `tasks.json` lives in. */
  dir: string;
  clock?: () => number;
  emitReminder?: (reminder: ReminderEvent) => void;
}

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

const numberOr = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const colorOf = (value: unknown, fallback: string): string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;

const lockOf = (value: unknown): Project["lock"] => (isLock(value) ? value : "titles");

const projectOf = (value: unknown, index: number): Project | null => {
  const item = recordOf(value);
  if (item === null) return null;
  const id = textOf(item["id"]);
  const name = clipped(item["name"], 60);
  if (id.length === 0 || name.length === 0) return null;
  return {
    id,
    name,
    color: colorOf(item["color"], PROJECT_COLORS[index % PROJECT_COLORS.length] ?? PROJECT_COLORS[0]),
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
  private emitReminder: ((reminder: ReminderEvent) => void) | null;
  /** The day each reminder was last sent, so each fires once a day. */
  private reminded: Map<string, string>;
  /** Reminders the person snoozed: the time to send them again. */
  private snoozes: Map<string, number>;
  private timer: ReturnType<typeof setInterval> | null;

  constructor(options: TasksOptions) {
    this.dir = options.dir;
    this.clock = options.clock ?? (() => Date.now());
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

  private async current(): Promise<TasksState> {
    const now = this.clock();
    const { projects, tasks, duties } = await this.rows();
    await this.normalize(duties, dateOf(now));
    const today = todayItems(tasks, duties, now);
    return { projects, tasks, duties, today, done: today.filter((item) => item.done).length, total: today.length };
  }

  async toggleTask(id: unknown): Promise<TasksState> {
    const task = typeof id === "string" ? taskOf(await taskModel.get(id)) : null;
    if (task !== null) {
      const done = !task.done;
      await taskModel.edit(task.id, { done, doneAt: done ? this.clock() : null });
    }
    return this.current();
  }

  /** Done today, or undone: the run grows when the last due day was done too, and shrinks back. */
  async toggleDuty(id: unknown): Promise<TasksState> {
    const duty = typeof id === "string" ? dutyOf(await dutyModel.get(id)) : null;
    if (duty !== null) await dutyModel.edit(duty.id, toggledDuty(duty, dateOf(this.clock())));
    return this.current();
  }

  /** Read the day, the time and the title from a phrase and add it as a task. */
  async addTaskFromText(text: unknown, project: unknown): Promise<TasksState> {
    const parsed = parseTask(textOf(text), this.clock());
    const title = clipped(parsed.title, 200);
    if (title.length > 0) {
      await taskModel.add({
        title,
        project: await this.projectId(project),
        due: dueOf(parsed.due),
        time: timeValue(parsed.time),
        today: parsed.today,
        done: false,
        doneAt: null,
        created: this.clock(),
      });
    }
    return this.current();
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

export const tasksService = (_tasks: Tasks): Service =>
  defineService({
    name: "tasks",
    methods: [],
    events: ["reminder"],
  });
