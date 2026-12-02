/**
 * @file The labelled lines a lock screen draws: messages, the next task, the weather, what is
 * playing and the battery, each only when it has something to say and filtered by the person's
 * privacy choices.
 */

/** @import { TasksState } from "../../../contract.ts" */
/** @import { Weather } from "./weather.js" */

/**
 * @typedef {{ messages: "count" | "names", task: "title" | "count", weather: boolean, music: boolean }} LockPrivacy
 * @typedef {{ kind: "messages" | "next" | "weather" | "playing" | "battery", label: string, text: string, detail: string }} LockLine
 * @typedef {{ count: number, senders: string[] }} LockMessages
 * @typedef {{ level: number, charging: boolean, low: boolean }} LockBattery
 * @typedef {{
 *   messages: LockMessages,
 *   tasks: TasksState,
 *   weather: Weather | null,
 *   playing: { title: string, artist: string } | null,
 *   battery: LockBattery | null,
 *   privacy: LockPrivacy,
 * }} LockLinesInput
 */

import { lockToday } from "./lock.js";

/** @type {TasksState} */
const EMPTY = { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 };

/** @type {Readonly<Record<string, string>>} */
const WEATHER_WORDS = Object.freeze({
  sun: "clear",
  cloud: "cloudy",
  rain: "rain",
  snow: "snow",
  storm: "storm",
});

/**
 * @param {number} value
 * @returns {number}
 */
const whole = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/**
 * @param {LockLinesInput} input
 * @returns {LockLine[]}
 */
export const lockLines = (input) => {
  const privacy = input.privacy;
  const messages = input.messages;
  const state = input.tasks ?? EMPTY;
  const count = whole(messages.count);
  const total = whole(state.total);
  const done = Math.min(whole(state.done), total);
  const remaining = Math.max(0, total - done);
  const nextItem = Array.isArray(state.today) ? (state.today.find((item) => !item.done) ?? null) : null;
  const today = lockToday(state);
  const weather = input.weather;
  const playing = input.playing;
  const battery = input.battery;

  /** @type {LockLine[]} */
  const lines = [];

  if (count > 0) {
    const named = privacy.messages === "names";
    lines.push({
      kind: "messages",
      label: "Messages",
      text: named ? messages.senders.join(", ") : count + " new",
      detail: named ? count + " new" : "",
    });
  }

  if (privacy.task === "count") {
    if (remaining > 0) lines.push({ kind: "next", label: "Next", text: remaining + " left", detail: nextItem?.time ?? "" });
  } else if (today !== null && today.next !== null)
    lines.push({ kind: "next", label: "Next", text: today.next.title, detail: nextItem?.time ?? "" });

  if (privacy.weather && weather !== null)
    lines.push({
      kind: "weather",
      label: "Weather",
      text: String(Math.round(weather.temp)) + "\u00b0 " + (WEATHER_WORDS[weather.icon] ?? weather.icon),
      detail: weather.place,
    });

  if (privacy.music && playing !== null)
    lines.push({ kind: "playing", label: "Playing", text: playing.title, detail: playing.artist });

  if (battery !== null && (battery.charging || battery.low))
    lines.push({
      kind: "battery",
      label: "Battery",
      text: whole(battery.level) + "%",
      detail: battery.charging ? "charging" : "low",
    });

  return lines;
};
