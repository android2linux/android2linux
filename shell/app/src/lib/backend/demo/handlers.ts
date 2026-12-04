/**
 * @file The fake backend the shot and demo tools drive the shell with: every handler `shot.ts` used
 * to register inline, moved here and fed from the JSON files in `data/`. The values follow the
 * shapes in `contract.ts`; nothing new is invented and nothing leaves the machine. A caller may
 * trigger an incoming call or an SMS later through the returned helpers.
 */
import type {
  About,
  App,
  Brightness,
  CallAudio,
  CallInfo,
  CallLogEntry,
  CallsState,
  Cameras,
  Catalogue,
  CatalogueDefault,
  Contact,
  Conversation,
  Display,
  Duty,
  Entry,
  InstallChoice,
  Installed,
  Listing,
  Message,
  MobileApns,
  MobileData,
  MusicAlbum,
  MusicCover,
  Network,
  PhotoEntry,
  PhotoThumb,
  Place,
  Privacy,
  Project,
  SecurityState,
  SendResult,
  Storage,
  Task,
  TasksState,
  TerminalStatus,
  TodayItem,
  Updates,
  Volume,
  Wifi,
  WifiNetworks,
} from "../../../../../contract.ts";

/** The catalogue file as `apps/catalogue.py` writes it: the apps and a fresh machine's defaults. */
export interface DemoCatalogue {
  base: string;
  apps: App[];
  defaults: CatalogueDefault[];
}

/** A conversation's messages as `conversations.json` keeps them: each offset in minutes before now. */
interface MessageSeed {
  offset: number;
  mine: boolean;
  read: boolean;
  text: string;
}

interface ConversationSeed {
  number: string;
  messages: MessageSeed[];
}

/** A recent call as `calls.json` keeps it: an offset in minutes before now. */
interface CallSeed {
  number: string;
  direction: "in" | "out";
  missed: boolean;
  offset: number;
  seconds: number;
}

interface ProjectSeed {
  id: string;
  name: string;
  color: string;
  lock: Project["lock"];
}

/** A task as `tasks.json` keeps it: a due date as days from today. */
interface TaskSeed {
  title: string;
  project?: string | null;
  dueInDays?: number | null;
  time?: string | null;
  today?: boolean;
  done?: boolean;
}

interface DutySeed {
  title: string;
  time: string | null;
  days: number[];
  streak: number;
  doneToday: boolean;
}

interface TodaySeed {
  kind: "task" | "duty";
  title: string;
  project?: string | null;
}

interface TasksFile {
  projects: ProjectSeed[];
  tasks: TaskSeed[];
  duties: DutySeed[];
  todayOrder: TodaySeed[];
}

/** A file entry as `files.json` keeps it: its modification as minutes before now. */
interface FileEntrySeed {
  name: string;
  kind: "folder" | "file";
  size: number;
  type: string;
  offset: number;
}

interface ListingSeed {
  path: string;
  entries: FileEntrySeed[];
}

interface FilesFile {
  storage: Storage;
  places: Place[];
  listings: ListingSeed[];
}

/** A track as `music.json` keeps it: its file under `data/`, its tags and its length. */
interface DemoTrackSeed {
  file: string;
  title: string;
  track: number;
  duration: number;
}

/** An album as `music.json` keeps it. */
export interface DemoAlbumSeed {
  id: string;
  name: string;
  artist: string;
  year: number;
  cover: string;
  tracks: DemoTrackSeed[];
}

/** What a caller may do after a handler has been installed. */
export interface FakeBackend {
  /** Ring an incoming call from a contact (its id or number); null when there is no such contact. */
  emitIncomingCall(contactId: string): CallInfo | null;
  /** Append an incoming SMS to a conversation (a contact's id or its number); null when none. */
  emitMessage(conversation: string, text: string): Message | null;
  /** The conversations as the list handler answers them, for a script to pick a number. */
  conversations(): Conversation[];
}

/** The data the handlers work on, already parsed from the JSON files beside this module. */
export interface DemoData {
  tasks: TasksFile;
  conversations: ConversationSeed[];
  contacts: Contact[];
  calls: CallSeed[];
  files: FilesFile;
  music: DemoAlbumSeed[] | null;
  catalogue: DemoCatalogue;
  locks: App[];
  homes: App[];
}

/** A prepared set of photos: real files already turned into URLs, or the gradients when null. */
export interface DemoPhotoSet {
  entries: PhotoEntry[];
  thumbs: Map<string, string>;
  views: Map<string, string>;
}

/** The environment-specific pieces the handlers need; the Node wrapper and the page fill them. */
export interface DemoEnv {
  data: DemoData;
  /** Resolve a file under `data/` to a URL the page can load (data URL in Node, relative in the demo). */
  mediaUrl: (file: string) => string;
  profilePicture: string | null;
  /** Real photos, or null to draw the gradients. */
  photos: DemoPhotoSet | null;
  system: { hostname: string; uptime: number; kernel: string };
  now?: () => number;
  homeTopics?: boolean;
  /** Start as a person with no name and no picture, so setup can be shown from empty. */
  freshPerson?: boolean;
}

/** The handful of things the handlers need from a backend, which both wrappers provide. */
export interface DemoApp {
  handle(name: string, fn: (args: unknown[]) => Promise<unknown>): void;
  emit(name: string, value: unknown): void;
  ready?: boolean;
  running?: boolean;
  gpuInfo?: () => Promise<unknown> | unknown;
  camera?: { frame: { jpeg: Uint8Array } | null } | undefined;
}

/** The argument picker the real `str` helper provides, kept here so this module has no app import. */
const str = (args: unknown[], index: number): string => {
  const value = args[index];
  return typeof value === "string" ? value : "";
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const pad = (value: number): string => String(value).padStart(2, "0");

const dateText = (ms: number): string => {
  const date = new Date(ms);
  return String(date.getFullYear()) + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
};

const recordOf = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const digitsOf = (value: string): string => value.replace(/[^0-9]/g, "");


const PHOTO_PALETTES = [
  ["#8fb8e8", "#f6d3c0", "#5a6a86", "#fff3cf"],
  ["#f7b267", "#f4845f", "#2b2d42", "#ffe0a3"],
  ["#1d3557", "#457b9d", "#0b132b", "#f1faee"],
  ["#0b132b", "#3a506b", "#1c2541", "#f5d491"],
  ["#2b9348", "#55a630", "#1b4332", "#d8f3dc"],
  ["#b5179e", "#f72585", "#3a0ca3", "#ffd6ff"],
];

const photoSvg = (index: number, tall: boolean): string => {
  const [top, middle, ridge, sun] = PHOTO_PALETTES[index % PHOTO_PALETTES.length] ?? PHOTO_PALETTES[0]!;
  const width = tall ? 900 : 300;
  const height = tall ? 1200 : 300;
  const body =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + String(width) + '" height="' + String(height) +
    '" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + top + '"/><stop offset="0.7" stop-color="' + middle + '"/></linearGradient></defs>' +
    '<rect width="300" height="400" fill="url(#g)"/>' +
    '<circle cx="' + String(60 + (index * 37) % 180) + '" cy="' + String(90 + (index * 23) % 80) + '" r="' + String(18 + (index % 3) * 6) + '" fill="' + sun + '" opacity="0.85"/>' +
    '<path d="M0 250 L70 ' + String(190 + (index % 4) * 10) + ' L140 250 L210 ' + String(200 + (index % 5) * 8) + ' L300 260 L300 400 L0 400Z" fill="' + ridge + '" opacity="0.75"/>' +
    '<path d="M0 300 L80 ' + String(260 + (index % 3) * 10) + ' L160 305 L240 ' + String(265 + (index % 4) * 9) + ' L300 300 L300 400 L0 400Z" fill="' + ridge + '" opacity="0.95"/>' +
    '</svg>';
  return "data:image/svg+xml," + encodeURIComponent(body);
};

/** The gradient photos the tool has always made, with their times relative to `now`. */
const gradientPhotos = (now: () => number): { entries: PhotoEntry[]; thumbs: Map<string, string>; views: Map<string, string> } => {
  const current = new Date(now());
  const day = (offset: number, hours: number, minutes: number): number =>
    new Date(current.getFullYear(), current.getMonth(), current.getDate() - offset, hours, minutes).getTime();
  const seeds: Array<[number, number, number, number, number, string]> = [
    [0, 14, 32, 3264, 2448, "Ultrawide · 8 MP"],
    [0, 14, 30, 3264, 2448, "Ultrawide · 8 MP"],
    [0, 14, 27, 4032, 3024, "Wide · 12 MP"],
    [0, 14, 24, 3264, 2448, "Ultrawide · 8 MP"],
    [0, 14, 20, 4032, 3024, "Wide · 12 MP"],
    [1, 18, 12, 4032, 3024, "Wide · 12 MP"],
    [1, 18, 8, 3264, 2448, "Ultrawide · 8 MP"],
    [1, 18, 3, 4032, 3024, ""],
    [1, 17, 58, 3264, 2448, "Ultrawide · 8 MP"],
    [3, 11, 42, 3264, 2448, "Ultrawide · 8 MP"],
    [3, 11, 36, 4032, 3024, "Wide · 12 MP"],
    [3, 11, 30, 3264, 2448, "Ultrawide · 8 MP"],
    [3, 11, 24, 4032, 3024, ""],
  ];
  const entries = seeds.map(([offset, hours, minutes, width, height, camera], index) => {
    const takenAt = day(offset, hours, minutes);
    const at = new Date(takenAt);
    const name = "IMG_" + String(at.getFullYear()) + pad(at.getMonth() + 1) + pad(at.getDate()) + "_" + pad(at.getHours()) + pad(at.getMinutes()) + pad(index) + ".jpg";
    return { name, takenAt, width, height, camera, bytes: 2400000 + index * 137000 };
  });
  return {
    entries,
    thumbs: new Map(entries.map((entry, index) => [entry.name, photoSvg(index, false)])),
    views: new Map(entries.map((entry, index) => [entry.name, photoSvg(index, true)])),
  };
};

/**
 * Register every demo handler on `app` from already-parsed data. Both the Node wrapper and the
 * browser bridge call this; nothing here touches the filesystem or a Node built-in.
 * @param app
 * @param env
 */
export const createDemoHandlers = (app: DemoApp, env: DemoEnv): FakeBackend => {
  const now = env.now ?? Date.now;
  const minutesAgo = (minutes: number): number => now() - minutes * 60000;
  let serial = 0;
  const nextId = (prefix: string): string => prefix + String(++serial);

  app.handle("systemInfo", () => Promise.resolve({ ...env.system }));
  let person = env.freshPerson === true
    ? { name: "", picture: null as string | null }
    : { name: "Jane Doe", picture: env.profilePicture };
  app.handle("me", () => Promise.resolve({ ...person }));
  app.handle("setMe", (args: unknown[]) => {
    const input = recordOf(args[0]);
    const name = typeof input["name"] === "string" ? input["name"].trim().slice(0, 80) : "";
    const picture = typeof input["picture"] === "string" && input["picture"].length > 0 ? input["picture"] : null;
    person = { name, picture };
    return Promise.resolve({ ...person });
  });
  app.handle("battery", () => Promise.resolve({ present: true, level: 82, charging: "no" }));
  app.handle("modem", () => Promise.resolve({ present: true, signal: 71, tech: "4G", operator: "Operator", data: true }));
  // The lock's PIN with made-up values: a PIN is needed, and 2468 opens it.
  app.handle("pinRequired", () => Promise.resolve(true));
  app.handle("unlock", (args: unknown[]) => Promise.resolve({ ok: str(args, 0) === "2468", wait: 0 }));

  // Tasks: `tasks.json`'s projects, tasks and duties in memory, with the same edits as before.
  const COLORS = ["#4f46e5", "#0f766e", "#c2410c", "#475569", "#be185d", "#0369a1", "#4d7c0f", "#7c3aed"];
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const tasksFile = env.data.tasks;
  const today = dateText(now());
  let taskClock = 0;
  const stamp = (): number => 1764000000000 + ++taskClock;
  const projects: Project[] = tasksFile.projects.map((project) => ({ ...project, created: stamp() }));
  const validProject = (value: unknown): string | null =>
    typeof value === "string" && projects.some((project) => project.id === value) ? value : null;
  const dueOfDays = (days: number | null | undefined): string | null =>
    typeof days === "number" ? dateText(now() + days * 86400000) : null;
  const tasks: Task[] = tasksFile.tasks.map((seed) => ({
    id: nextId("task-"),
    title: seed.title,
    project: validProject(seed.project),
    due: dueOfDays(seed.dueInDays),
    time: seed.time ?? null,
    today: seed.today === true,
    done: seed.done === true,
    doneAt: seed.done === true ? stamp() : null,
    created: stamp(),
  }));
  const duties: Duty[] = tasksFile.duties.map((seed) => ({
    id: nextId("duty-"),
    title: seed.title,
    days: [...seed.days],
    time: seed.time,
    doneOn: seed.doneToday ? today : null,
    streak: seed.streak,
    created: stamp(),
  }));
  const todayOrder: Array<{ kind: "task" | "duty"; id: string }> = [];
  for (const entry of tasksFile.todayOrder) {
    if (entry.kind === "duty") {
      const duty = duties.find((item) => item.title === entry.title);
      if (duty !== undefined) todayOrder.push({ kind: "duty", id: duty.id });
    } else {
      const task = tasks.find((item) => item.title === entry.title && (entry.project === undefined || item.project === entry.project));
      if (task !== undefined) todayOrder.push({ kind: "task", id: task.id });
    }
  }

  const dueToday = (task: Task): boolean => {
    const current = dateText(now());
    return task.today || task.due === current || (task.due !== null && task.due < current && !task.done);
  };

  const tasksState = (): TasksState => {
    const current = dateText(now());
    const items: TodayItem[] = [];
    const seen = new Set<string>();
    for (const entry of todayOrder) {
      const key = entry.kind + ":" + entry.id;
      if (seen.has(key)) continue;
      if (entry.kind === "duty") {
        const duty = duties.find((item) => item.id === entry.id);
        if (duty === undefined) continue;
        seen.add(key);
        items.push({ kind: "duty", id: duty.id, title: duty.title, time: duty.time, done: duty.doneOn === current, project: null });
      } else {
        const task = tasks.find((item) => item.id === entry.id);
        if (task === undefined) continue;
        seen.add(key);
        items.push({ kind: "task", id: task.id, title: task.title, time: task.time, done: task.done, project: task.project });
      }
    }
    for (const task of tasks) {
      const key = "task:" + task.id;
      if (seen.has(key) || !dueToday(task)) continue;
      seen.add(key);
      items.push({ kind: "task", id: task.id, title: task.title, time: task.time, done: task.done, project: task.project });
    }
    const done = items.filter((item) => item.done).length;
    return {
      projects: projects.map((project) => ({ ...project })),
      tasks: tasks.map((task) => ({ ...task })),
      duties: duties.map((duty) => ({ ...duty, days: [...duty.days] })),
      today: items,
      done,
      total: items.length,
    };
  };

  const textOf = (value: unknown, limit: number): string => (typeof value === "string" ? value.trim().slice(0, limit) : "");
  const timeOf = (value: unknown): string | null => (typeof value === "string" && /^\d{2}:\d{2}$/.test(value) ? value : null);
  const dueOf = (value: unknown): string | null => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
  const lockOf = (value: unknown): Project["lock"] => (value === "titles" || value === "counts" || value === "hidden" ? value : "titles");
  const daysOf = (value: unknown): number[] =>
    Array.isArray(value) ? [...new Set(value.filter((day): day is number => typeof day === "number" && day >= 0 && day <= 6))].sort((left, right) => left - right) : [...ALL_DAYS];

  const addTask = (input: Record<string, unknown>): TasksState => {
    const title = textOf(input["title"], 200);
    if (title.length === 0) return tasksState();
    tasks.push({
      id: nextId("task-"),
      title,
      project: validProject(input["project"]),
      due: dueOf(input["due"]),
      time: timeOf(input["time"]),
      today: input["today"] === true,
      done: false,
      doneAt: null,
      created: stamp(),
    });
    return tasksState();
  };

  const addTaskFromText = (text: unknown, project: unknown): TasksState => {
    const title = textOf(text, 200);
    return addTask({ title, project: validProject(project), due: dateText(now()), today: true });
  };

  const updateTask = (id: unknown, patch: Record<string, unknown>): TasksState => {
    const task = tasks.find((item) => item.id === id);
    if (task === undefined) return tasksState();
    if ("title" in patch) {
      const title = textOf(patch["title"], 200);
      if (title.length > 0) task.title = title;
    }
    if ("project" in patch) task.project = validProject(patch["project"]);
    if ("due" in patch) task.due = dueOf(patch["due"]);
    if ("time" in patch) task.time = timeOf(patch["time"]);
    if ("today" in patch && typeof patch["today"] === "boolean") task.today = patch["today"];
    return tasksState();
  };

  const toggleTask = (id: unknown): TasksState => {
    const task = tasks.find((item) => item.id === id);
    if (task === undefined) return tasksState();
    task.done = !task.done;
    task.doneAt = task.done ? stamp() : null;
    return tasksState();
  };

  const deleteTask = (id: unknown): TasksState => {
    const index = tasks.findIndex((item) => item.id === id);
    if (index >= 0) tasks.splice(index, 1);
    return tasksState();
  };

  const addProject = (input: Record<string, unknown>): TasksState => {
    const name = textOf(input["name"], 60);
    if (name.length === 0) return tasksState();
    const color = typeof input["color"] === "string" && /^#[0-9a-f]{6}$/i.test(input["color"]) ? input["color"] : COLORS[projects.length % COLORS.length] ?? COLORS[0];
    projects.push({ id: nextId("project-"), name, color, lock: lockOf(input["lock"]), created: stamp() });
    return tasksState();
  };

  const updateProject = (id: unknown, patch: Record<string, unknown>): TasksState => {
    const project = projects.find((item) => item.id === id);
    if (project === undefined) return tasksState();
    if ("name" in patch) {
      const name = textOf(patch["name"], 60);
      if (name.length > 0) project.name = name;
    }
    if ("color" in patch && typeof patch["color"] === "string" && /^#[0-9a-f]{6}$/i.test(patch["color"])) project.color = patch["color"].toLowerCase();
    if ("lock" in patch) project.lock = lockOf(patch["lock"]);
    return tasksState();
  };

  const deleteProject = (id: unknown): TasksState => {
    const index = projects.findIndex((item) => item.id === id);
    if (index >= 0) projects.splice(index, 1);
    for (const task of tasks) if (task.project === id) task.project = null;
    return tasksState();
  };

  const addDuty = (input: Record<string, unknown>): TasksState => {
    const title = textOf(input["title"], 200);
    if (title.length === 0) return tasksState();
    duties.push({ id: nextId("duty-"), title, days: daysOf(input["days"]), time: timeOf(input["time"]), doneOn: null, streak: 0, created: stamp() });
    return tasksState();
  };

  const updateDuty = (id: unknown, patch: Record<string, unknown>): TasksState => {
    const duty = duties.find((item) => item.id === id);
    if (duty === undefined) return tasksState();
    if ("title" in patch) {
      const title = textOf(patch["title"], 200);
      if (title.length > 0) duty.title = title;
    }
    if ("days" in patch) duty.days = daysOf(patch["days"]);
    if ("time" in patch) duty.time = timeOf(patch["time"]);
    return tasksState();
  };

  const toggleDuty = (id: unknown): TasksState => {
    const duty = duties.find((item) => item.id === id);
    if (duty === undefined) return tasksState();
    const current = dateText(now());
    if (duty.doneOn === current) {
      duty.doneOn = null;
      duty.streak = Math.max(0, duty.streak - 1);
    } else {
      duty.doneOn = current;
      duty.streak += 1;
    }
    return tasksState();
  };

  const deleteDuty = (id: unknown): TasksState => {
    const index = duties.findIndex((item) => item.id === id);
    if (index >= 0) duties.splice(index, 1);
    return tasksState();
  };

  app.handle("tasks", () => Promise.resolve(tasksState()));
  app.handle("addTask", (args: unknown[]) => Promise.resolve(addTask(recordOf(args[0]))));
  app.handle("addTaskFromText", (args: unknown[]) => Promise.resolve(addTaskFromText(args[0], args[1])));
  app.handle("updateTask", (args: unknown[]) => Promise.resolve(updateTask(args[0], recordOf(args[1]))));
  app.handle("toggleTask", (args: unknown[]) => Promise.resolve(toggleTask(args[0])));
  app.handle("deleteTask", (args: unknown[]) => Promise.resolve(deleteTask(args[0])));
  app.handle("addProject", (args: unknown[]) => Promise.resolve(addProject(recordOf(args[0]))));
  app.handle("updateProject", (args: unknown[]) => Promise.resolve(updateProject(args[0], recordOf(args[1]))));
  app.handle("deleteProject", (args: unknown[]) => Promise.resolve(deleteProject(args[0])));
  app.handle("addDuty", (args: unknown[]) => Promise.resolve(addDuty(recordOf(args[0]))));
  app.handle("updateDuty", (args: unknown[]) => Promise.resolve(updateDuty(args[0], recordOf(args[1]))));
  app.handle("toggleDuty", (args: unknown[]) => Promise.resolve(toggleDuty(args[0])));
  app.handle("deleteDuty", (args: unknown[]) => Promise.resolve(deleteDuty(args[0])));

  // Messages: `conversations.json`'s threads in memory; a sent message joins its own thread.
  const conversationSeeds = env.data.conversations;
  const messageOf = (number: string, seed: MessageSeed): Message => ({
    id: nextId("msg-"),
    number,
    text: seed.text,
    at: minutesAgo(seed.offset),
    mine: seed.mine,
    state: seed.mine ? "sent" : "received",
    read: seed.read,
  });
  const conversationsState = conversationSeeds.map((seed) => ({
    number: seed.number,
    messages: [...seed.messages].sort((left, right) => right.offset - left.offset).map((message) => messageOf(seed.number, message)),
  }));
  const conversationList = (): Conversation[] =>
    conversationsState
      .map((thread) => {
        const ordered = [...thread.messages].sort((left, right) => left.at - right.at);
        const last = ordered[ordered.length - 1];
        return {
          number: thread.number,
          last: last !== undefined ? last.text.split("\n")[0] ?? "" : "",
          at: last !== undefined ? last.at : 0,
          unread: thread.messages.filter((message) => !message.mine && !message.read).length,
        };
      })
      .sort((left, right) => right.at - left.at);

  const threadFor = (number: string): { number: string; messages: Message[] } => {
    const existing = conversationsState.find((thread) => thread.number === number);
    if (existing !== undefined) return existing;
    const created = { number, messages: [] };
    conversationsState.push(created);
    return created;
  };

  app.handle("messagesAvailable", () => Promise.resolve(true));
  app.handle("conversations", () => Promise.resolve(conversationList()));
  app.handle("conversation", (args: unknown[]) => {
    const thread = conversationsState.find((entry) => entry.number === str(args, 0));
    if (thread === undefined) return Promise.resolve([]);
    for (const message of thread.messages) if (!message.mine) message.read = true;
    return Promise.resolve([...thread.messages].sort((left, right) => left.at - right.at).map((message) => ({ ...message })));
  });
  app.handle("sendMessage", (args: unknown[]) => {
    const number = str(args, 0);
    const text = str(args, 1);
    if (number.length === 0) return Promise.resolve({ ok: false, error: "No number" });
    const thread = threadFor(number);
    thread.messages.push({ id: nextId("msg-"), number, text, at: now(), mine: true, state: "sent", read: true });
    return Promise.resolve({ ok: true, error: "" } satisfies SendResult);
  });

  // Phone: the people in `contacts.json`, the calls in `calls.json`, and a live call on top.
  const contactsSeed = env.data.contacts;
  let contacts: Contact[] = contactsSeed.map((contact) => ({ ...contact, numbers: contact.numbers.map((number) => ({ ...number })) }));
  const contactFor = (value: string): Contact | undefined => {
    const digits = digitsOf(value);
    const found = contacts.find((contact) => contact.id === value);
    if (found !== undefined) return found;
    return contacts.find((contact) =>
      contact.numbers.some((entry) => {
        const other = digitsOf(entry.number);
        return other === digits || (digits.length >= 8 && other.length >= 8 && digits.slice(-8) === other.slice(-8));
      }),
    );
  };
  const contactName = (number: string): string => contactFor(number)?.name ?? "";
  const callSeeds = env.data.calls;
  let phoneLog: CallLogEntry[] = callSeeds
    .map((seed) => ({
      id: nextId("call-"),
      number: seed.number,
      name: contactName(seed.number),
      direction: seed.direction,
      missed: seed.missed,
      at: minutesAgo(seed.offset),
      seconds: seed.seconds,
    }))
    .sort((left, right) => right.at - left.at);
  let phoneAudio: CallAudio = { available: true, speaker: true, muted: false };
  let phoneCall: CallInfo | null = null;

  app.handle("contacts", () => Promise.resolve(contacts));
  app.handle("saveContact", (args: unknown[]) => {
    const input = recordOf(args[0]);
    const numbers: Array<{ number: string; kind: string }> = [];
    const list = Array.isArray(input["numbers"]) ? input["numbers"] : [];
    for (const item of list) {
      const entry = recordOf(item);
      const number = typeof entry["number"] === "string" ? entry["number"].trim() : "";
      if (number.length === 0) continue;
      const kind = typeof entry["kind"] === "string" && entry["kind"].length > 0 ? entry["kind"] : "mobile";
      numbers.push({ number, kind });
    }
    const name = typeof input["name"] === "string" ? input["name"].trim() : "";
    const id = typeof input["id"] === "string" ? input["id"] : "";
    const favorite = input["favorite"] === true;
    if (id.length === 0) {
      contacts = [...contacts, { id: nextId("contact-new-"), name, numbers, favorite }];
    } else {
      contacts = contacts.map((contact) => (contact.id === id ? { ...contact, name, numbers, favorite } : contact));
    }
    return Promise.resolve(contacts);
  });
  app.handle("deleteContact", (args: unknown[]) => {
    const id = str(args, 0);
    contacts = contacts.filter((contact) => contact.id !== id);
    return Promise.resolve(contacts);
  });
  app.handle("importContacts", () => {
    contacts = [...contacts, { id: nextId("contact-imported-"), name: "Renata Lopes", numbers: [{ number: "+55 11 5555-0120", kind: "mobile" }], favorite: false }];
    return Promise.resolve({ added: 1, contacts });
  });
  app.handle("calls", () => Promise.resolve({ current: phoneCall, log: phoneLog.map((entry) => ({ ...entry })), audio: { ...phoneAudio } } satisfies CallsState));
  app.handle("dial", (args: unknown[]) => {
    const number = str(args, 0);
    phoneCall = { id: "call-live", number, name: contactName(number), direction: "out", state: "dialing", startedAt: now(), answeredAt: 0 };
    app.emit("call", phoneCall);
    return Promise.resolve({ ...phoneCall });
  });
  app.handle("answer", () => {
    if (phoneCall !== null) {
      phoneCall = { ...phoneCall, state: "active", answeredAt: now() };
      app.emit("call", phoneCall);
    }
    return Promise.resolve(undefined);
  });
  app.handle("hangup", () => {
    if (phoneCall !== null) {
      const ended: CallInfo = { ...phoneCall, state: "ended" };
      phoneCall = null;
      app.emit("call", ended);
    }
    return Promise.resolve(undefined);
  });
  app.handle("sendTones", () => Promise.resolve(undefined));
  app.handle("setCallAudio", (args: unknown[]) => {
    phoneAudio = { ...phoneAudio, speaker: args[0] === true, muted: args[1] === true };
    return Promise.resolve({ ...phoneAudio });
  });

  app.handle("gpuInfo", () => Promise.resolve(app.gpuInfo !== undefined ? app.gpuInfo() : { renderer: "demo", vendor: "demo" }));

  // Files: the tree in `files.json`, with the same in-memory edits.
  const filesFile = env.data.files;
  const places: Place[] = filesFile.places.map((place) => ({ ...place }));
  const listings = new Map<string, Listing>();
  for (const seed of filesFile.listings) {
    const entries: Entry[] = seed.entries.map((entry) => ({
      name: entry.name,
      kind: entry.kind,
      size: entry.size,
      modified: minutesAgo(entry.offset),
      type: entry.type,
    }));
    listings.set(seed.path, { path: seed.path, entries });
  }
  const listingOf = (path: string): Listing => {
    const listing = listings.get(path);
    if (listing === undefined) throw new Error("no such folder");
    return listing;
  };
  const parentOf = (path: string): string => {
    const at = path.lastIndexOf("/");
    return at < 0 ? "" : path.slice(0, at);
  };
  const childOf = (path: string): string => {
    const at = path.lastIndexOf("/");
    return at < 0 ? path : path.slice(at + 1);
  };
  const makeDir = (path: string): Listing => {
    const parent = parentOf(path);
    const listing = listingOf(parent);
    if (!listing.entries.some((entry) => entry.name === childOf(path))) listing.entries.push({ name: childOf(path), kind: "folder", size: 0, modified: now(), type: "Folder" });
    listings.set(path, { path, entries: [] });
    return listing;
  };
  const rename = (path: string, name: string): Listing => {
    const parent = parentOf(path);
    const listing = listingOf(parent);
    const entry = listing.entries.find((item) => item.name === childOf(path));
    if (entry !== undefined) entry.name = name;
    return listing;
  };
  const remove = (path: string): Listing => {
    const parent = parentOf(path);
    const listing = listingOf(parent);
    listing.entries = listing.entries.filter((item) => item.name !== childOf(path));
    listings.delete(path);
    return listing;
  };

  app.handle("places", () => Promise.resolve(places));
  app.handle("listDir", (args: unknown[]) => {
    try {
      return Promise.resolve(listingOf(str(args, 0)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("makeDir", (args: unknown[]) => {
    try {
      return Promise.resolve(makeDir(str(args, 0)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("rename", (args: unknown[]) => {
    try {
      return Promise.resolve(rename(str(args, 0), str(args, 1)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("remove", (args: unknown[]) => {
    try {
      return Promise.resolve(remove(str(args, 0)));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
  app.handle("storage", () => Promise.resolve({ ...filesFile.storage }));

  // Two cameras, as on the phone: the switch is live and the chip names the one in use.
  const cameras: Cameras = { current: "ultrawide", cameras: [{ id: "ultrawide", label: "Ultrawide · 8 MP" }, { id: "macro", label: "Macro · 5 MP" }] };
  app.handle("cameras", () => Promise.resolve(cameras));
  app.handle("selectCamera", (args: unknown[]) => {
    cameras.current = str(args, 0);
    return Promise.resolve(cameras);
  });
  // A photo is only named here: the shot tool never writes the person's Pictures.
  let shotNumber = 0;
  app.handle("takePhoto", () => {
    const frame = app.camera !== undefined ? app.camera.frame : null;
    return Promise.resolve({
      path: "Pictures/IMG_shot_" + String(++shotNumber) + ".jpg",
      preview: frame !== null ? "data:image/jpeg;base64," + bytesToBase64(frame.jpeg) : "",
    });
  });

  // Photos: `data/photos/` when it has images, otherwise the gradients.
  const photoSet = env.photos ?? gradientPhotos(now);
  let currentPhotos: PhotoEntry[] = photoSet.entries;
  app.handle("photos", () => Promise.resolve(currentPhotos.map((entry) => ({ ...entry }))));
  app.handle("photoThumbs", (args: unknown[]) => {
    const names = Array.isArray(args[0]) ? args[0] : [];
    const answer: PhotoThumb[] = [];
    for (const name of names) {
      if (typeof name !== "string") continue;
      const data = photoSet.thumbs.get(name);
      if (data !== undefined) answer.push({ name, data });
    }
    return Promise.resolve(answer);
  });
  app.handle("photoView", (args: unknown[]) => Promise.resolve(photoSet.views.get(str(args, 0)) ?? ""));
  app.handle("deletePhoto", (args: unknown[]) => {
    const name = str(args, 0);
    currentPhotos = currentPhotos.filter((entry) => entry.name !== name);
    return Promise.resolve(currentPhotos.map((entry) => ({ ...entry })));
  });

  // Music: the generated albums in `music.json`, their covers, and each track's URL. The wrapper
  // decides how a file becomes a URL (a data URL in Node, a relative path in the page).
  const musicSeeds = env.data.music ?? [];
  const musicAlbums: MusicAlbum[] = [];
  const musicTracks = new Map<string, string>();
  const musicCovers = new Map<string, string>();
  for (const seed of musicSeeds) {
    const tracks = seed.tracks.map((track) => {
      const id = "demo-" + seed.id + "-" + String(track.track);
      musicTracks.set(id, env.mediaUrl(track.file));
      return { id, title: track.title, artist: seed.artist, track: track.track, duration: track.duration };
    });
    musicAlbums.push({ id: seed.id, name: seed.name, artist: seed.artist, year: seed.year, tracks });
    const cover = env.mediaUrl(seed.cover);
    if (cover.length > 0) musicCovers.set(seed.id, cover);
  }
  app.handle("musicLibrary", () => Promise.resolve(musicAlbums.map((album) => ({ ...album, tracks: album.tracks.map((track) => ({ ...track })) }))));
  app.handle("musicCovers", (args: unknown[]) => {
    const ids = Array.isArray(args[0]) ? args[0] : [];
    const answer: MusicCover[] = [];
    for (const id of ids) {
      if (typeof id !== "string") continue;
      const data = musicCovers.get(id);
      if (data !== undefined) answer.push({ albumId: id, data });
    }
    return Promise.resolve(answer);
  });
  app.handle("musicStream", (args: unknown[]) => Promise.resolve(musicTracks.get(str(args, 0)) ?? ""));
  // The demo's tracks load from their own URLs (musicStream); only the installed app needs bytes.
  app.handle("musicTrack", () => Promise.resolve({ type: "", data: "" }));

  // Quick settings: fixed values, so the phone's panel is filled, and live toggles.
  let brightness: Brightness = { present: true, level: 60 };
  let screenSettings = { screenOffSeconds: 60, lockOn: "power-key" as "screen-off" | "power-key" };
  let volume: Volume = { present: true, level: 40, muted: false };
  let wifi: Wifi = { present: true, on: true, connected: true };
  app.handle("screenSettings", () => Promise.resolve({ ...screenSettings }));
  app.handle("setScreenOffSeconds", (args: unknown[]) => {
    const seconds = typeof args[0] === "number" ? args[0] : Number(args[0]);
    if (![0, 30, 60, 120, 300, 600].includes(seconds)) return Promise.reject(new Error("screen off must be 0, 30, 60, 120, 300 or 600 seconds"));
    screenSettings = { ...screenSettings, screenOffSeconds: seconds };
    return Promise.resolve({ ...screenSettings });
  });
  app.handle("setLockOn", (args: unknown[]) => {
    const lockOn = str(args, 0);
    if (lockOn !== "screen-off" && lockOn !== "power-key") return Promise.reject(new Error('lock must be "screen-off" or "power-key"'));
    screenSettings = { ...screenSettings, lockOn };
    return Promise.resolve({ ...screenSettings });
  });
  app.handle("brightness", () => Promise.resolve({ ...brightness }));
  app.handle("setBrightness", (args: unknown[]) => {
    brightness = { present: true, level: typeof args[0] === "number" ? args[0] : Number(args[0]) };
    return Promise.resolve({ ...brightness });
  });
  app.handle("volume", () => Promise.resolve({ ...volume }));
  app.handle("setVolume", (args: unknown[]) => {
    const level = typeof args[0] === "number" ? args[0] : Number(args[0]);
    volume = { ...volume, level };
    return Promise.resolve({ ...volume });
  });
  app.handle("haptic", () => Promise.resolve(false));
  app.handle("setMuted", (args: unknown[]) => {
    volume = { ...volume, muted: args[0] === true };
    return Promise.resolve({ ...volume });
  });
  app.handle("wifi", () => Promise.resolve({ ...wifi }));
  app.handle("setWifi", (args: unknown[]) => {
    wifi = { ...wifi, on: args[0] === true, connected: args[0] === true };
    return Promise.resolve({ ...wifi });
  });

  // Wi-Fi networks, mobile data and airplane mode: made-up names, never a real one.
  let wifiNetworks: WifiNetworks = {
    present: true,
    on: true,
    networks: [
      { ssid: "Home", signal: 92, secure: true, active: true, known: true },
      { ssid: "Office", signal: 74, secure: true, active: false, known: true },
      { ssid: "Cafe Wi-Fi", signal: 58, secure: true, active: false, known: false },
      { ssid: "Guest", signal: 26, secure: false, active: false, known: false },
    ],
  };
  let mobile: MobileData = {
    present: true,
    on: true,
    problem: "",
    carrier: { name: "Claro BR", code: "72405" },
    apn: { mode: "auto", name: "claro.com.br", username: "claro", hasPassword: true, ipType: "" },
  };
  let mobileApns: MobileApns = {
    carrier: { name: "Claro BR", code: "72405" },
    entries: [
      { provider: "Claro", apn: "claro.com.br", username: "claro", password: "claro" },
      { provider: "Claro", apn: "bandalarga.claro.com.br", username: "claro", password: "claro" },
    ],
  };
  let airplane = { present: true, on: false };
  app.handle("wifiNetworks", () => Promise.resolve({ ...wifiNetworks, networks: wifiNetworks.networks.map((entry) => ({ ...entry })) }));
  app.handle("joinWifi", (args: unknown[]) => {
    const ssid = str(args, 0);
    const password = str(args, 1);
    const network = wifiNetworks.networks.find((entry) => entry.ssid === ssid);
    if (network === undefined) return Promise.resolve({ ok: false, error: "Network not found" });
    if (network.secure && !network.known && password.length === 0) return Promise.resolve({ ok: false, error: "Password required" });
    wifiNetworks = {
      present: true,
      on: true,
      networks: wifiNetworks.networks.map((entry) =>
        entry.ssid === ssid ? { ...entry, active: true, known: true } : { ...entry, active: false },
      ),
    };
    return Promise.resolve({ ok: true, error: "" });
  });
  app.handle("mobileData", () => Promise.resolve({ ...mobile, carrier: { ...mobile.carrier }, apn: { ...mobile.apn } }));
  app.handle("setMobileData", (args: unknown[]) => {
    mobile = { ...mobile, on: args[0] === true };
    return Promise.resolve({ ...mobile, carrier: { ...mobile.carrier }, apn: { ...mobile.apn } });
  });
  app.handle("mobileApns", () =>
    Promise.resolve({ carrier: { ...mobileApns.carrier }, entries: mobileApns.entries.map((entry) => ({ ...entry })) }),
  );
  app.handle("setMobileApn", (args: unknown[]) => {
    const choice = recordOf(args[0]);
    if (choice["mode"] === "auto") {
      mobile = { ...mobile, apn: { ...mobile.apn, mode: "auto" } };
    } else if (choice["mode"] === "manual") {
      const apn = typeof choice["apn"] === "string" ? choice["apn"] : "";
      const username = typeof choice["username"] === "string" ? choice["username"] : "";
      const password = typeof choice["password"] === "string" ? choice["password"] : "";
      const ip = choice["ipType"];
      const ipType = ip === "ipv4" || ip === "ipv6" || ip === "ipv4v6" ? ip : "";
      mobile = { ...mobile, apn: { mode: "manual", name: apn, username, hasPassword: password.length > 0, ipType } };
    }
    return Promise.resolve({ ...mobile, carrier: { ...mobile.carrier }, apn: { ...mobile.apn } });
  });
  app.handle("airplane", () => Promise.resolve({ ...airplane }));
  app.handle("setAirplane", (args: unknown[]) => {
    airplane = { ...airplane, on: args[0] === true };
    wifi = { ...wifi, on: args[0] !== true, connected: args[0] !== true };
    mobile = { ...mobile, on: args[0] !== true && mobile.on };
    return Promise.resolve({ ...airplane });
  });

  // Settings: the network and display of the shot machine, privacy and updates as the image has
  // them, and the About page with the live host's own kernel and uptime.
  const network: Network = {
    interfaces: [
      {
        name: "enp0s2",
        kind: "wired",
        state: "routable",
        mac: "52:54:00:12:34:56",
        addresses: ["10.0.2.15/24"],
        gateway: "10.0.2.2",
        method: "DHCP",
      },
    ],
    dns: ["10.0.2.3"],
    online: true,
  };
  let display: Display = {
    outputs: [
      {
        name: "Virtual-1",
        description: "Red Hat, Inc. QEMU Monitor",
        current: { width: 1920, height: 1200, refresh: 60 },
        modes: [
          { width: 1920, height: 1200, refresh: 60 },
          { width: 1280, height: 800, refresh: 60 },
          { width: 1024, height: 768, refresh: 60 },
        ],
        scale: 1,
      },
    ],
  };
  let privacy: Privacy = {
    blocking: true,
    hosts: 80412,
    permissions: [
      { name: "Location", setting: "ask", note: "Asks each time" },
      { name: "Camera and microphone", setting: "ask", note: "Asks each time" },
      { name: "Notifications", setting: "block", note: "Never asked: sites are refused" },
      { name: "Pop-ups", setting: "allow", note: "Opened as tabs" },
    ],
  };
  let updates: Updates = {
    current: "20261120",
    available: "",
    state: "idle",
    message: "",
    checked: minutesAgo(5),
    server: "http://10.0.2.2:8000/",
  };
  const about: About = {
    name: "carlOS",
    version: "20261120",
    sealed: true,
    hostname: env.system.hostname,
    kernel: env.system.kernel,
    uptime: env.system.uptime,
    memory: { total: 4 * 1024 * 1024 * 1024, available: 2.5 * 1024 * 1024 * 1024 },
    storage: { ...filesFile.storage },
  };

  app.handle("network", () => Promise.resolve(network));
  app.handle("display", () => Promise.resolve(display));
  app.handle("setScale", (args: unknown[]) => {
    const scale = typeof args[1] === "number" ? args[1] : Number(args[1]);
    display = { outputs: display.outputs.map((entry) => (entry.name === str(args, 0) ? { ...entry, scale } : entry)) };
    return Promise.resolve(display);
  });
  app.handle("setMode", (args: unknown[]) => {
    const width = typeof args[1] === "number" ? args[1] : Number(args[1]);
    const height = typeof args[2] === "number" ? args[2] : Number(args[2]);
    display = {
      outputs: display.outputs.map((entry) => {
        if (entry.name !== str(args, 0)) return entry;
        const mode = entry.modes.find((candidate) => candidate.width === width && candidate.height === height) ?? entry.current;
        return { ...entry, current: mode };
      }),
    };
    return Promise.resolve(display);
  });
  app.handle("privacy", () => Promise.resolve(privacy));
  app.handle("setBlocking", (args: unknown[]) => {
    privacy = { ...privacy, blocking: args[0] === true };
    return Promise.resolve(privacy);
  });
  app.handle("updates", () => Promise.resolve(updates));
  app.handle("checkUpdates", () => {
    updates = { ...updates, state: "checking", message: "" };
    return Promise.resolve(updates);
  });
  app.handle("installUpdate", () => {
    updates = { ...updates, state: "installing", message: "" };
    return Promise.resolve(updates);
  });
  app.handle("restart", () => Promise.resolve(true));
  app.handle("about", () => Promise.resolve(about));

  // Store: the catalogue from `demo/catalogue.json`, and an installed list kept in memory. Every
  // change answers the list and emits "installed", as the real backend does.
  const catalogueFile = env.data.catalogue;
  let installed: Installed[] = [];
  const cloneApp = (entry: App): App => ({
    ...entry,
    icon: { ...entry.icon },
    categories: [...entry.categories],
    layouts: [...entry.layouts],
    uses: [...entry.uses],
    lock: entry.lock === null ? null : { ...entry.lock },
    tested: entry.tested.map((test) => ({ ...test })),
    window: entry.window === null ? null : { ...entry.window },
    adapter: entry.adapter === null ? null : { ...entry.adapter },
  });
  const cloneInstalled = (list: Installed[]): Installed[] =>
    list.map((entry) => ({
      ...cloneApp(entry),
      granted: [...entry.granted],
      start: entry.start,
      notifications: entry.notifications,
      addedAt: entry.addedAt,
      updatedAt: entry.updatedAt,
    }));
  const grantedIn = (uses: string[], value: unknown): string[] => {
    if (!Array.isArray(value)) return [];
    const granted: string[] = [];
    for (const item of value) {
      if (typeof item === "string" && uses.includes(item) && !granted.includes(item)) granted.push(item);
    }
    return granted;
  };
  const choiceOf = (uses: string[], value: unknown): InstallChoice => {
    const record = recordOf(value);
    return {
      granted: grantedIn(uses, record["granted"]),
      start: record["start"] === true,
      notifications: record["notifications"] === true,
    };
  };
  const announceInstalled = (): Installed[] => {
    const list = cloneInstalled(installed);
    app.emit("installed", list);
    return list;
  };
  for (const entry of catalogueFile.defaults) {
    const app = catalogueFile.apps.find((candidate) => candidate.id === entry.id);
    if (app === undefined) continue;
    const at = now() + installed.length;
    installed.push({
      ...cloneApp(app),
      granted: [...app.uses],
      start: entry.start,
      notifications: app.uses.includes("notifications"),
      addedAt: at,
      updatedAt: at,
    });
  }
  const storeCatalogue = (): Catalogue => ({
    base: catalogueFile.base,
    apps: catalogueFile.apps.map(cloneApp),
    defaults: catalogueFile.defaults.map((entry) => ({ ...entry })),
    fetchedAt: now(),
    offline: false,
  });
  const installApp = (rawApp: unknown, rawChoice: unknown): Installed[] => {
    const source = recordOf(rawApp);
    const id = typeof source["id"] === "string" ? source["id"] : "";
    // The shell's own apps are never installable from the Store.
    if (source["kind"] === "shell" || id.length === 0) return cloneInstalled(installed);
    const appRecord = rawApp as App;
    const choice = choiceOf(appRecord.uses, rawChoice);
    const existing = installed.find((entry) => entry.id === id);
    const record: Installed = {
      ...cloneApp(appRecord),
      granted: choice.granted,
      start: choice.start,
      notifications: choice.notifications,
      addedAt: existing !== undefined ? existing.addedAt : now(),
      updatedAt: now(),
    };
    installed = existing !== undefined ? installed.map((entry) => (entry.id === id ? record : entry)) : [...installed, record];
    return announceInstalled();
  };
  const updateInstalled = (id: string, rawChoice: unknown): Installed[] => {
    installed = installed.map((entry) => {
      if (entry.id !== id) return entry;
      const choice = choiceOf(entry.uses, rawChoice);
      return { ...entry, granted: choice.granted, start: choice.start, notifications: choice.notifications, updatedAt: now() };
    });
    return announceInstalled();
  };
  const uninstallApp = (id: string): Installed[] => {
    installed = installed.filter((entry) => entry.id !== id);
    return announceInstalled();
  };
  const inspectSite = (url: string): App => {
    let host = "";
    try {
      host = new URL(url).hostname;
    } catch {
      host = "";
    }
    const id = host.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "site";
    return {
      id,
      kind: "site",
      name: host,
      description: "",
      icon: { name: "", url: "", file: "", text: host.length > 0 ? host.charAt(0).toUpperCase() : "", ink: false },
      color: "",
      categories: [],
      layouts: ["phone", "desktop"],
      entry: url,
      window: null,
      adapter: null,
      uses: [],
      version: "",
      lock: null,
      home: null,
      source: "site",
      tested: [],
    };
  };
  app.handle("storeCatalogue", () => Promise.resolve(storeCatalogue()));
  app.handle("installedApps", () => Promise.resolve(cloneInstalled(installed)));
  app.handle("installApp", (args: unknown[]) => Promise.resolve(installApp(args[0], args[1])));
  app.handle("updateInstalled", (args: unknown[]) => Promise.resolve(updateInstalled(str(args, 0), args[1])));
  app.handle("uninstallApp", (args: unknown[]) => Promise.resolve(uninstallApp(str(args, 0))));
  app.handle("appAdapter", () => Promise.resolve({ css: "", js: "", runAt: "document-idle" })); // The demo carries no adapter code.
  app.handle("appOrigin", () => Promise.resolve("")); // The demo serves no Light apps.
  app.handle("lockLooks", () => Promise.resolve(env.data.locks));
  app.handle("homeLooks", () => Promise.resolve(env.data.homes));
  app.handle("inspectSite", (args: unknown[]) => Promise.resolve(inspectSite(str(args, 0))));

  // The demo has no terminal, security or session controls, and nothing to snooze: answer "not
  // here" in the contract's shape.
  app.handle("snooze", () => Promise.resolve(false));
  app.handle("terminalStatus", () => Promise.resolve({ available: false, mode: "none" } satisfies TerminalStatus));
  app.handle("terminalOpen", () => Promise.resolve(""));
  app.handle("terminalWrite", () => Promise.resolve(undefined));
  app.handle("terminalResize", () => Promise.resolve(undefined));
  app.handle("terminalClose", () => Promise.resolve(undefined));
  app.handle("setScreen", () => Promise.resolve(false));
  app.handle("leaveSession", () => Promise.resolve(false));
  app.handle("powerOff", () => Promise.resolve(false));
  app.handle("security", () => Promise.resolve({ encrypted: false, unlock: "none", recoveryKey: false, state: "idle", message: "" } satisfies SecurityState));
  app.handle("setPin", () => Promise.resolve({ encrypted: false, unlock: "none", recoveryKey: false, state: "idle", message: "" } satisfies SecurityState));
  app.handle("createRecoveryKey", () => Promise.resolve({ encrypted: false, unlock: "none", recoveryKey: false, state: "idle", message: "" } satisfies SecurityState));
  app.handle("takeRecoveryKey", () => Promise.resolve(""));
  app.handle("powerwash", () => Promise.resolve(false));

  // The new home's own topics (contract.ts Events): the offer from Messages, Runs' week and the
  // Workshop's existence. They have no real app behind them, so they come from here and only here;
  // the missed calls are the call log's.
  // A test that needs a bare home passes `homeTopics: false`.
  if (env.homeTopics !== false) {
    const homeTopics: Record<string, unknown> = {
      suggested: { from: "Messages", offer: "Make an app for the Lisbon bills?", why: "You and Ana paid in three places this week." },
      runs: { distance: 12.4, unit: "km", period: "week", runs: 3 },
      workshop: true,
    };
    let published = 0;
    const timer = setInterval(() => {
      if (!app.ready || !app.running) return;
      for (const [topic, value] of Object.entries(homeTopics)) app.emit(topic, value);
      published += 1;
      if (published >= 3) clearInterval(timer);
    }, 700);
    if (typeof timer.unref === "function") timer.unref();
  }

  return {
    conversations: conversationList,
    emitIncomingCall: (contactId: string): CallInfo | null => {
      const contact = contactFor(contactId);
      if (contact === undefined) return null;
      const number = contact.numbers[0]?.number ?? contactId;
      phoneCall = { id: nextId("call-in-"), number, name: contact.name, direction: "in", state: "ringing", startedAt: now(), answeredAt: 0 };
      app.emit("call", phoneCall);
      return { ...phoneCall };
    },
    // The contract has no SMS event: the shell polls the conversations, so this changes the state
    // they are read from and the next poll carries the new message.
    emitMessage: (conversation: string, text: string): Message | null => {
      const contact = contactFor(conversation);
      if (contact === undefined) return null;
      const number = contact.numbers[0]?.number ?? conversation;
      const message: Message = { id: nextId("msg-"), number, text, at: now(), mine: false, state: "received", read: false };
      threadFor(number).messages.push(message);
      return { ...message };
    },
  };
};
