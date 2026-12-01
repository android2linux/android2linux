/**
 * @file The lock screen's arithmetic: the PIN's length and pause, the words it says while it waits,
 * the date it writes, and the Today strip and projects it may show from the Tasks store.
 */

/** @import { Project, TasksState, TodayItem } from "../../../contract.ts" */

/** How long the keypad waits after a digit before trying the PIN. */
export const PIN_PAUSE = 400;
export const PIN_MIN = 4;
export const PIN_MAX = 16;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * The lock's date: "Tuesday, 1 December", as the clock tile writes it.
 * @param {Date} date
 * @returns {string}
 */
export const lockDate = (date) => WEEKDAYS[date.getDay()] + ", " + date.getDate() + " " + MONTHS[date.getMonth()];

/**
 * One more digit, unless the PIN is already at its longest.
 * @param {string} digits
 * @param {string} digit
 * @returns {string}
 */
export const pinAppend = (digits, digit) => (digits.length >= PIN_MAX ? digits : digits + digit);

/**
 * The dots after a backspace.
 * @param {string} digits
 * @returns {string}
 */
export const pinBackspace = (digits) => digits.slice(0, -1);

/**
 * The words under the keypad while the backend's rate limit counts down.
 * @param {number} seconds
 * @returns {string}
 */
export const waitText = (seconds) => "Try again in " + String(Math.max(1, Math.ceil(seconds))) + " s";

/**
 * @typedef {{ title: string, project: { name: string, color: string } | null }} LockNext
 * @typedef {{ done: number, total: number, next: LockNext | null }} LockToday
 * @typedef {{ name: string, color: string, open: number, next: string | null }} LockProject
 */

/**
 * The lock's Today strip: the day's progress and the next task when its project allows the title.
 * Answers null when there is nothing planned.
 * @param {TasksState} state
 * @returns {LockToday | null}
 */
export const lockToday = (state) => {
  const total = typeof state.total === "number" && state.total > 0 ? Math.floor(state.total) : 0;
  if (total === 0) return null;
  const done = typeof state.done === "number" && state.done > 0 ? Math.min(Math.floor(state.done), total) : 0;
  const nextItem = state.today.find((item) => !item.done) ?? null;
  const nextProject = nextItem === null ? null : projectOf(state, nextItem);
  const titled = nextItem !== null && (nextProject === null || nextProject.lock === "titles");
  const next = titled ? { title: nextItem.title, project: nextProject === null ? null : { name: nextProject.name, color: nextProject.color } } : null;
  return { done, total, next };
};

/**
 * The projects the lock may show: hidden ones are left out, counts show only the number, and
 * titles also show the next open task's title.
 * @param {TasksState} state
 * @returns {LockProject[]}
 */
export const lockProjects = (state) =>
  state.projects
    .filter((project) => project.lock !== "hidden")
    .map((project) => {
      const open = state.tasks.filter((task) => task.project === project.id && !task.done);
      return {
        name: project.name,
        color: project.color,
        open: open.length,
        next: project.lock === "titles" && open.length > 0 ? open[0].title : null,
      };
    });

/**
 * @param {TasksState} state
 * @param {TodayItem} item
 * @returns {Project | null}
 */
const projectOf = (state, item) => state.projects.find((project) => project.id === item.project) ?? null;
