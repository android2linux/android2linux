/**
 * @file What Tasks and Today reckon, one copy for the backend that keeps the rows and the page (and
 * the demo) that show them: dates as "YYYY-MM-DD", times as "HH:MM", a phrase read into a task's
 * title, day and time (English or Portuguese), a duty's run of days, and Today's list. Pure.
 */

export const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** What a phrase becomes: its title without the day and the time, and what they said. */
export interface ParsedTask {
  title: string;
  due: string | null;
  time: string | null;
  today: boolean;
}

export const pad = (value: number): string => String(value).padStart(2, "0");

export const dateOf = (now: number): string => {
  const date = new Date(now);
  return String(date.getFullYear()) + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
};

export const timeOf = (now: number): string => {
  const date = new Date(now);
  return pad(date.getHours()) + ":" + pad(date.getMinutes());
};

export const minutesOf = (now: number): number => {
  const date = new Date(now);
  return date.getHours() * 60 + date.getMinutes();
};

export const parseDate = (text: string): Date | null => {
  const match = DATE.exec(text);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
};

export const dueOf = (value: unknown): string | null =>
  typeof value === "string" && parseDate(value) !== null ? value : null;

export const timeValue = (value: unknown): string | null =>
  typeof value === "string" && TIME.test(value) ? value : null;

export const minutesOfTime = (text: string): number | null => {
  if (!TIME.test(text)) return null;
  const hours = Number(text.slice(0, 2));
  const minutes = Number(text.slice(3, 5));
  return hours * 60 + minutes;
};

export const dayDate = (now: number, delta: number): string => {
  const date = new Date(now);
  date.setDate(date.getDate() + delta);
  return dateOf(date.getTime());
};

/** The last due date strictly before `today`, or null when the duty has none. */
export const previousDueDate = (days: number[], today: string): string | null => {
  const base = parseDate(today);
  if (base === null) return null;
  for (let back = 1; back <= 7; back += 1) {
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() - back);
    if (days.includes(date.getDay())) return dateOf(date.getTime());
  }
  return null;
};

interface TimePattern {
  re: RegExp;
  hour: number;
  minute: number;
  ampm: number;
}

const TIME_PATTERNS: TimePattern[] = [
  { re: /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, hour: 1, minute: 2, ampm: 3 },
  { re: /(?:^|[\s,])(?:at|às|as)\s+(\d{1,2})(?::(\d{2}))?\s*h?(?=$|[\s,.;])/i, hour: 1, minute: 2, ampm: 0 },
  { re: /\b(\d{1,2})\s*h(?::?(\d{2}))?\b/i, hour: 1, minute: 2, ampm: 0 },
  { re: /\b(\d{1,2}):(\d{2})\b/, hour: 1, minute: 2, ampm: 0 },
];

interface Span {
  start: number;
  end: number;
}

interface DayWord {
  re: RegExp;
  day: "today" | "tomorrow" | number;
}

const DAY_WORDS: DayWord[] = [
  { re: /\b(?:today|hoje)\b/gi, day: "today" },
  { re: /\b(?:tomorrow|amanh[aã])(?![a-zà-ú])/gi, day: "tomorrow" },
  { re: /\b(?:sunday|domingo)\b/gi, day: 0 },
  { re: /\b(?:monday|segunda(?:-feira)?)\b/gi, day: 1 },
  { re: /\b(?:tuesday|ter[cç]a(?:-feira)?)\b/gi, day: 2 },
  { re: /\b(?:wednesday|quarta(?:-feira)?)\b/gi, day: 3 },
  { re: /\b(?:thursday|quinta(?:-feira)?)\b/gi, day: 4 },
  { re: /\b(?:friday|sexta(?:-feira)?)\b/gi, day: 5 },
  { re: /\b(?:saturday|s[aá]bado)\b/gi, day: 6 },
];

/** The next occurrence of a weekday, strictly after today ("monday" on a Monday is in a week). */
const nextWeekday = (now: number, weekday: number): number => {
  const current = new Date(now).getDay();
  let delta = (weekday - current + 7) % 7;
  if (delta === 0) delta = 7;
  return delta;
};

/** The day, the time and the title a phrase asks for, English or Portuguese. Pure. */
export function parseTask(text: string, now: number): ParsedTask {
  const spans: Span[] = [];
  let day: DayWord["day"] | null = null;
  let dayAt = -1;
  for (const word of DAY_WORDS) {
    for (const match of text.matchAll(word.re)) {
      const start = match.index ?? 0;
      spans.push({ start, end: start + match[0].length });
      if (start > dayAt) {
        dayAt = start;
        day = word.day;
      }
    }
  }

  let time: string | null = null;
  let timeSpan: Span | null = null;
  for (const pattern of TIME_PATTERNS) {
    const match = pattern.re.exec(text);
    if (match === null) continue;
    let hours = Number(match[pattern.hour]);
    const rawMinute = pattern.minute > 0 ? match[pattern.minute] : undefined;
    const rawAmpm = pattern.ampm > 0 ? match[pattern.ampm] : undefined;
    const minute = rawMinute === undefined || rawMinute === "" ? 0 : Number(rawMinute);
    if (!Number.isInteger(hours) || minute < 0 || minute > 59) continue;
    if (rawAmpm !== undefined && rawAmpm !== "") {
      if (hours < 1 || hours > 12) continue;
      hours = (hours % 12) + (rawAmpm.toLowerCase() === "pm" ? 12 : 0);
    }
    if (hours > 23) continue;
    time = pad(hours) + ":" + pad(minute);
    const leading = match[0].length - match[0].trimStart().length;
    let start = match.index + leading;
    const before = text.slice(0, start);
    const prefix = /(?:^|[\s,])(?:at|às|as)\s+$/i.exec(before);
    if (prefix !== null) start -= prefix[0].length;
    timeSpan = { start, end: match.index + match[0].length };
    break;
  }
  if (timeSpan !== null) spans.push(timeSpan);

  let title = text;
  for (const span of spans.sort((left, right) => right.start - left.start)) {
    title = title.slice(0, span.start) + " " + title.slice(span.end);
  }
  title = title.replace(/\s+/g, " ").replace(/^[\s,.;:-]+/, "").replace(/[\s,.;:-]+$/, "");
  title = title.slice(0, 200);
  if (title.length > 0) title = title.slice(0, 1).toUpperCase() + title.slice(1);

  let due: string | null = null;
  let today = false;
  if (day === "today") {
    due = dateOf(now);
    today = true;
  } else if (day === "tomorrow") {
    due = dayDate(now, 1);
  } else if (typeof day === "number") {
    due = dayDate(now, nextWeekday(now, day));
  }
  return { title, due, time, today };
}

/** A task as Today reads it. */
export interface TodayTask {
  id: string;
  title: string;
  project: string | null;
  due: string | null;
  time: string | null;
  today: boolean;
  done: boolean;
  created: number;
}

/** A duty as Today reads it. */
export interface TodayDuty {
  id: string;
  title: string;
  days: number[];
  time: string | null;
  doneOn: string | null;
  created: number;
}

/** One line of Today: a duty due today, or a task due today, asked for today, or overdue and open. */
export interface TodayItem {
  kind: "task" | "duty";
  id: string;
  title: string;
  time: string | null;
  done: boolean;
  project: string | null;
}

/** Whether a task belongs on Today: asked for today, due today, or overdue and not done. */
export const onToday = (task: TodayTask, today: string): boolean =>
  task.today || task.due === today || (task.due !== null && task.due < today && !task.done);

/** Today's list at `now`: untimed first in the order they were made, then timed by their time. */
export const todayItems = (tasks: TodayTask[], duties: TodayDuty[], now: number): TodayItem[] => {
  const today = dateOf(now);
  const weekday = new Date(now).getDay();
  const items: TodayItem[] = [];
  const created = new Map<string, number>();
  for (const duty of duties) {
    if (!duty.days.includes(weekday)) continue;
    items.push({ kind: "duty", id: duty.id, title: duty.title, time: duty.time, done: duty.doneOn === today, project: null });
    created.set("duty:" + duty.id, duty.created);
  }
  for (const task of tasks) {
    if (!onToday(task, today)) continue;
    items.push({ kind: "task", id: task.id, title: task.title, time: task.time, done: task.done, project: task.project });
    created.set("task:" + task.id, task.created);
  }
  items.sort((left, right) => {
    if (left.time === null && right.time !== null) return -1;
    if (left.time !== null && right.time === null) return 1;
    if (left.time !== null && right.time !== null && left.time !== right.time) return left.time < right.time ? -1 : 1;
    return (created.get(left.kind + ":" + left.id) ?? 0) - (created.get(right.kind + ":" + right.id) ?? 0);
  });
  return items;
};

/** A duty done today, or undone: its new last day and run (the run grows when the last due day was done too). */
export const toggledDuty = (duty: { days: number[]; doneOn: string | null; streak: number }, today: string): { doneOn: string | null; streak: number } => {
  if (duty.doneOn === today) return { doneOn: previousDueDate(duty.days, today), streak: Math.max(0, duty.streak - 1) };
  const previous = previousDueDate(duty.days, today);
  const chained = previous !== null && duty.doneOn === previous;
  return { doneOn: today, streak: chained ? duty.streak + 1 : 1 };
};

/** Whether a duty's run is broken by today: its last due day before today was missed. */
export const runBroken = (duty: { days: number[]; doneOn: string | null; streak: number }, today: string): boolean =>
  duty.doneOn !== today && duty.streak !== 0 && duty.doneOn !== previousDueDate(duty.days, today);
