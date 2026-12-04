/**
 * @file A stand-in for carlOS, for working on the look outside the shell: it installs a fake
 * `window.carlos` only when the page is opened on its own (top level, nothing injected). Inside the
 * shell the real client is there (a controlled frame) or the page is in the shell's iframe, and this
 * does nothing. In development, `__dev.theme({ ink: "#ffe08a" })` in the console tries a colour.
 */

import { installDevCarlos } from "@carlos/host/dev";

const theme = { id: "wallpaper", name: "Wallpaper", ground: "#101114", ink: "#ffffff", inkDim: "#c8ccd6", accent: "#2d7dff", font: "Selawik, sans-serif", fontUrl: "" };
const glance = {
  person: { name: "Jane Doe", picture: null },
  today: { done: 3, total: 7, next: { title: "Book the flat", time: "16:00", project: { name: "Lisbon trip", color: "#c8553d" } } },
  projects: [
    { name: "carlOS", color: "#5b4ee8", open: 4, next: "Tasks: the app and Today" },
    { name: "Phone guides", color: "#0f766e", open: 3, next: "Guide: your own session" },
    { name: "Lisbon trip", color: "#c8553d", open: 5, next: "Book the flat" },
    { name: "Taxes 2026", color: "#475569", open: 2, next: null },
  ],
  hub: { total: 4, apps: [{ count: 4, mark: { image: "", glyph: "/.carlos/icons/os-app-messages.svg", text: "", color: "#00807e", ink: false } }] },
  weather: { temp: 28, icon: "sun", place: "Rio de Janeiro" },
  wallpaper: "/.carlos/wallpapers/dunes-mist.jpg",
};
const answers = {
  "lock.info": () => ({ theme, privacy: { messages: "count", task: "title", weather: true, music: true }, pinRequired: false, now: Date.now() }),
  "lock.glance": () => glance,
  "lock.unlock": () => "open",
  "lock.opened": () => null,
  "lock.shown": () => null,
};
const dev = installDevCarlos({ id: "lock-glance", name: "Glance", answers });

if (dev !== null)
  Reflect.set(window, "__dev", {
    ...Reflect.get(window, "__dev"),
    /** @param {Partial<typeof theme>} changes */
    theme: (changes) => {
      Object.assign(theme, changes);
      dev.emit("lock.theme", { ...theme });
    },
  });

export {};
