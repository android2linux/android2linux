/**
 * @file A stand-in for carlOS, for working on the home outside the shell: it installs a fake
 * `window.carlos` only when the page is opened on its own (top level, nothing injected). Inside the
 * shell the real client is there (a controlled frame) or the page is in the shell's iframe, and this
 * does nothing. In development, `__dev.options({ layout: "words" })` or `__dev.theme({ ground:
 * "#14161c" })` in the console tries a setting or a preset.
 */

/**
 * @typedef {{ present: boolean, ready: Promise<unknown>, can: (name: string) => boolean, request: (method: string, args?: unknown[]) => Promise<unknown>, on: (name: string, fn: (value: unknown) => void) => () => void }} Carlos
 */

const host = /** @type {{ carlos?: Carlos } & Window} */ (window);

if (host.carlos === undefined && window.top === window) {
  /** @type {Map<string, Set<(value: unknown) => void>>} */
  const listeners = new Map();
  const params = new URLSearchParams(location.search);
  const theme = { id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#e3dcd4", accent: "#f3ead8", font: "Selawik, sans-serif", fontUrl: "" };
  /** @type {Record<string, string>} */
  const options = { layout: params.get("layout") ?? "lines", marks: params.get("marks") ?? "square" };
  const info = () => ({ theme, options, insets: { top: 44, bottom: 56 }, person: { name: "Alan" }, now: Date.now() });
  const lines = [
    { kind: "messages", label: "Messages", text: "Mãe, Ana, Bruno", detail: "6 new" },
    { kind: "next", label: "Next", text: "Book the flat", detail: "14:00" },
    { kind: "weather", label: "Weather", text: "27° clear", detail: "Rio" },
  ];
  /** @param {string} id @param {string} name @param {string} color @param {string} glyph @param {string} [live] */
  const app = (id, name, color, glyph, live = "") => ({ id, name, live, mark: { image: "", glyph: glyph.length > 0 ? "/.carlos/icons/os-" + glyph + ".svg" : "", text: glyph.length > 0 ? "" : name.charAt(0), color, ink: false } });
  const apps = {
    pinned: [
      app("browser", "Browser", "#0050ef", "app-browser"), app("files", "Files", "#f0a30a", "app-files"), app("photos", "Photos", "#008a00", "app-photos", "2 new"),
      app("music", "Music", "#d80073", "app-music"), app("settings", "Settings", "#4d5b70", "app-settings"), app("store", "Store", "#1ba1e2", "app-store"),
      app("tasks", "Tasks", "#a20025", "app-tasks", "4 left"), app("notes", "Notes", "#6a00ff", "app-notes"), app("hacker-news", "Hacker News", "#ff6600", ""), app("github", "GitHub", "#24292e", "github"),
    ],
    others: [
      app("camera", "Camera", "#fa6800", "app-camera"), app("claude", "Claude", "#d97757", "app-claude"), app("messages", "Messages", "#00aba9", "app-messages", "6 new"),
      app("phone", "Phone", "#60a917", "app-phone", "1 missed"), app("terminal", "Terminal", "#0b0e14", "app-terminal"), app("whatsapp", "WhatsApp", "#128c4a", "app-whatsapp", "3 new"),
    ],
    dock: [app("phone", "Phone", "#60a917", "phone", "1 missed"), app("browser", "Browser", "#0050ef", "globe"), app("messages", "Messages", "#00aba9", "message", "6 new"), app("camera", "Camera", "#fa6800", "camera")],
  };
  const music = { title: "Águas de Março", artist: "Elis & Tom", playing: true, position: 84, duration: 245, at: Date.now() };
  /** @param {number} now */
  const playedTo = (now) => (music.playing ? music.position + (now - music.at) / 1000 : music.position);
  /** @type {Record<string, () => unknown>} */
  const answers = {
    "app.info": () => ({ id: "home-mustache", name: "Mustache", version: "dev", capabilities: [] }),
    "home.info": info,
    "home.lines": () => lines,
    "home.apps": () => apps,
    "home.music": () => (params.get("music") === "0" ? null : { ...music }),
    "home.music.toggle": () => {
      const now = Date.now();
      Object.assign(music, { position: playedTo(now), at: now, playing: !music.playing });
      return { ...music };
    },
    "home.music.next": () => Object.assign(music, { title: "Garota de Ipanema", artist: "Stan Getz & João Gilberto", position: 0, duration: 324, at: Date.now() }) && { ...music },
    "home.music.previous": () => Object.assign(music, { position: 0, at: Date.now() }) && { ...music },
    "home.open": () => null,
    "home.search": () => null,
    "home.shown": () => null,
  };
  host.carlos = {
    present: true,
    ready: Promise.resolve({ id: "home-mustache", name: "Mustache", version: "dev", capabilities: [] }),
    can: () => true,
    request: (method, args) => {
      console.info("carlos (dev):", method, ...(args ?? []));
      const answer = answers[method];
      return answer === undefined ? Promise.reject(new Error("no " + method + " in the dev stand-in")) : Promise.resolve(answer());
    },
    on: (name, fn) => {
      const set = listeners.get(name) ?? new Set();
      set.add(fn);
      listeners.set(name, set);
      return () => set.delete(fn);
    },
  };
  const tell = () => {
    for (const fn of listeners.get("home.info") ?? []) fn(info());
  };
  Reflect.set(window, "__dev", {
    /** @param {Partial<typeof theme>} changes */
    theme: (changes) => {
      Object.assign(theme, changes);
      tell();
    },
    /** @param {Record<string, string>} changes */
    options: (changes) => {
      Object.assign(options, changes);
      tell();
    },
  });
}

export {};
