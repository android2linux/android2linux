/**
 * @file A stand-in for carlOS, for working on the look outside the shell: it installs a fake
 * `window.carlos` only when the page is opened on its own (top level, nothing injected). Inside the
 * shell the real client is there (a controlled frame) or the page is in the shell's iframe, and this
 * does nothing. In development, `__dev.theme({ ground: "#14161c" })` in the console tries a preset.
 */

/**
 * @typedef {{ present: boolean, ready: Promise<unknown>, can: (name: string) => boolean, request: (method: string, args?: unknown[]) => Promise<unknown>, on: (name: string, fn: (value: unknown) => void) => () => void }} Carlos
 */

const host = /** @type {{ carlos?: Carlos } & Window} */ (window);

if (host.carlos === undefined && window.top === window) {
  /** @type {Map<string, Set<(value: unknown) => void>>} */
  const listeners = new Map();
  const theme = { id: "cobalt", name: "Cobalt", ground: "#2457c5", ink: "#f3ead8", inkDim: "#e3dcd4", accent: "#f3ead8", font: "Selawik, sans-serif", fontUrl: "" };
  const lines = [
    { kind: "messages", label: "Messages", text: "Ana, João", detail: "3 new" },
    { kind: "next", label: "Next", text: "Book the flat", detail: "14:00" },
    { kind: "weather", label: "Weather", text: "27° clear", detail: "Rio" },
    { kind: "playing", label: "Playing", text: "Águas de Março", detail: "Elis & Tom" },
  ];
  const music = { title: "Águas de Março", artist: "Elis & Tom", playing: true, position: 84, duration: 245, at: Date.now() };
  /** @param {number} now */
  const playedTo = (now) => (music.playing ? music.position + (now - music.at) / 1000 : music.position);
  /** @type {Record<string, () => unknown>} */
  const answers = {
    "app.info": () => ({ id: "lock-mustache", name: "Mustache", version: "dev", capabilities: [] }),
    "lock.info": () => ({ theme, privacy: { messages: "names", task: "title", weather: true, music: true }, pinRequired: false, now: Date.now() }),
    "lock.lines": () => lines,
    "lock.music": () => ({ ...music }),
    "lock.music.toggle": () => {
      const now = Date.now();
      Object.assign(music, { position: playedTo(now), at: now, playing: !music.playing });
      return { ...music };
    },
    "lock.music.next": () => Object.assign(music, { title: "Garota de Ipanema", artist: "Stan Getz & João Gilberto", position: 0, duration: 324, at: Date.now() }) && { ...music },
    "lock.music.previous": () => Object.assign(music, { position: 0, at: Date.now() }) && { ...music },
    "lock.unlock": () => "open",
    "lock.opened": () => null,
    "lock.shown": () => null,
  };
  host.carlos = {
    present: true,
    ready: Promise.resolve({ id: "lock-mustache", name: "Mustache", version: "dev", capabilities: [] }),
    can: () => true,
    request: (method) => {
      console.info("carlos (dev):", method);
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
  Reflect.set(window, "__dev", {
    /** @param {Partial<typeof theme>} changes */
    theme: (changes) => {
      Object.assign(theme, changes);
      for (const fn of listeners.get("lock.theme") ?? []) fn({ ...theme });
    },
  });
}

export {};
