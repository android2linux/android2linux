/**
 * @file The `device` store: the backend's collections as Light models (CONVENTIONS.md, "Data").
 *
 * The backend is not shaped as rows: one call answers a whole state (`tasks()` answers the
 * projects, the tasks, the duties and Today together), and a write answers the state after it. So
 * the adapter is built on **sources**: each loads its state once, keeps the last one, and lists the
 * models it feeds with how each one's rows are read from the state and written back. Reads are
 * answered from that state with Light's local query helpers; a write calls the backend and keeps
 * the state it answers. The store announces the written model's change; the adapter announces a
 * `sync` for the source's other models, and for every model of a source whose backend event brought
 * a new state, so each `liveRows` over them follows.
 *
 * An action that is no plain row write (toggling a task, adding one from a sentence) stays a
 * controller's call to the backend, which hands the answered state to `acceptState`.
 *
 * `src/app.js` imports this module, so `registerAdapterType` runs before the app's stores open, and
 * declares the store as `device: { adapter: "carlos" }`; a model lives there with
 * `$store: "device"`.
 */
import { AdapterType, registerAdapterType } from "@lightstart/app/stores.ts";
import { buildQueryResult, createAdapter, hasAdapter, registerStorageAdapter } from "@lightstart/light/model/adapter";
import { modelChanged } from "@lightstart/light/model/events";
import { backend } from "./index.js";

/** @import { QueryOptions, QueryPage, Row, StorageAdapter, WhereClause } from "@lightstart/light/model/types.ts" */
/** @import { ModelSchema } from "@lightstart/light/model/types.ts" */
/** @import { App } from "@lightstart/app" */
/** @import { Events, TasksState } from "../../../../contract.ts" */

/**
 * How one model reads its rows out of its source's state and writes them back. A write answers the
 * source's state after it; a model without one refuses that write.
 * @template S
 * @typedef {{
 *   rows: (state: S) => Row[],
 *   insert?: (row: Row) => Promise<S>,
 *   update?: (id: string, patch: Row, row: Row) => Promise<S>,
 *   remove?: (id: string) => Promise<S>,
 * }} ModelSource
 */

/**
 * A state the backend answers whole: how it loads, the event that brings a new one (and how its
 * value folds into the state, when it carries a part of it), and the models it feeds.
 * @template S
 * @typedef {{ load: () => Promise<S>, event?: keyof Events, fold?: (state: S, value: unknown) => S, models: Record<string, ModelSource<S>> }} Source
 */

/**
 * @param {unknown} value
 * @returns {string | null}
 */
const textOrNull = (value) => (typeof value === "string" ? value : null);

/**
 * The fields of a task, project or duty a write sends: the ones the row (or patch) carries.
 * @param {Row} row
 * @returns {import("../../../../contract.ts").TaskPatch}
 */
const taskFields = (row) => ({
  ...("title" in row ? { title: String(row.title) } : {}),
  ...("project" in row ? { project: textOrNull(row.project) } : {}),
  ...("due" in row ? { due: textOrNull(row.due) } : {}),
  ...("time" in row ? { time: textOrNull(row.time) } : {}),
  ...("today" in row ? { today: row.today === true } : {}),
});

/**
 * @param {unknown} value
 * @returns {value is "titles" | "counts" | "hidden"}
 */
const isLock = (value) => value === "titles" || value === "counts" || value === "hidden";

/**
 * @param {Row} row
 * @returns {import("../../../../contract.ts").ProjectPatch}
 */
const projectFields = (row) => ({
  ...("name" in row ? { name: String(row.name) } : {}),
  ...(typeof row.color === "string" && row.color.length > 0 ? { color: row.color } : {}),
  ...(isLock(row.lock) ? { lock: row.lock } : {}),
});

/**
 * @param {Row} row
 * @returns {import("../../../../contract.ts").DutyPatch}
 */
const dutyFields = (row) => ({
  ...("title" in row ? { title: String(row.title) } : {}),
  ...(Array.isArray(row.days) ? { days: row.days.filter((day) => typeof day === "number") } : {}),
  ...("time" in row ? { time: textOrNull(row.time) } : {}),
});

/**
 * Rows a model reads: plain copies, so a caller never edits the kept state.
 * @param {readonly object[]} list
 * @returns {Row[]}
 */
const rows = (list) => list.map((entry) => /** @type {Row} */ ({ ...entry }));

/** @type {Source<TasksState>} */
const tasksSource = {
  load: () => backend().call.tasks(),
  event: "tasks",
  models: {
    task: {
      rows: (state) => rows(state.tasks),
      insert: (row) => backend().call.addTask({ ...taskFields(row), title: String(row.title) }),
      update: (id, patch) => backend().call.updateTask(id, taskFields(patch)),
      remove: (id) => backend().call.deleteTask(id),
    },
    project: {
      rows: (state) => rows(state.projects),
      insert: (row) => backend().call.addProject({ ...projectFields(row), name: String(row.name) }),
      update: (id, patch) => backend().call.updateProject(id, projectFields(patch)),
      remove: (id) => backend().call.deleteProject(id),
    },
    duty: {
      rows: (state) => rows(state.duties),
      insert: (row) => backend().call.addDuty({ ...dutyFields(row), title: String(row.title) }),
      update: (id, patch) => backend().call.updateDuty(id, dutyFields(patch)),
      remove: (id) => backend().call.deleteDuty(id),
    },
    today: {
      rows: (state) => state.today.map((item) => /** @type {Row} */ ({ ...item, id: item.kind + ":" + item.id, item: item.id })),
    },
  },
};

/**
 * @param {Row} row
 * @returns {import("../../../../contract.ts").Contact}
 */
const contactOf = (row) => ({
  id: typeof row.id === "string" ? row.id : "",
  name: String(row.name ?? ""),
  numbers: Array.isArray(row.numbers) ? row.numbers.filter((entry) => typeof entry === "object" && entry !== null).map((entry) => ({ number: String(entry.number ?? ""), kind: String(entry.kind ?? "") })) : [],
  favorite: row.favorite === true,
});

/** @type {Source<import("../../../../contract.ts").Contact[]>} */
const contactsSource = {
  load: () => backend().call.contacts(),
  models: {
    contact: {
      rows: (list) => rows(list),
      insert: (row) => backend().call.saveContact({ ...contactOf(row), id: "" }),
      update: (_id, _patch, row) => backend().call.saveContact(contactOf(row)),
      remove: (id) => backend().call.deleteContact(id),
    },
  },
};

/** @type {Source<import("../../../../contract.ts").CallsState>} */
const callsSource = {
  load: () => backend().call.calls(),
  event: "callLog",
  fold: (state, log) => ({ ...state, log: Array.isArray(log) ? log : state.log }),
  models: { call: { rows: (state) => rows(state.log) } },
};

/** @type {Source<import("../../../../contract.ts").Conversation[]>} */
const conversationsSource = {
  load: () => backend().call.conversations(),
  models: { conversation: { rows: (list) => list.map((entry) => /** @type {Row} */ ({ ...entry, id: entry.number })) } },
};

/** @type {Source<import("../../../../contract.ts").PhotoEntry[]>} */
const photosSource = {
  load: () => backend().call.photos(),
  models: {
    photo: {
      rows: (list) => list.map((entry) => /** @type {Row} */ ({ ...entry, id: entry.name })),
      remove: (id) => backend().call.deletePhoto(id),
    },
  },
};

/** @type {Source<import("../../../../contract.ts").MusicAlbum[]>} */
const musicSource = {
  load: () => backend().call.musicLibrary(),
  models: {
    album: { rows: (albums) => albums.map(({ tracks: _tracks, ...album }) => /** @type {Row} */ ({ ...album })) },
    track: { rows: (albums) => albums.flatMap((album) => album.tracks.map((entry) => /** @type {Row} */ ({ ...entry, album: album.id }))) },
  },
};

/**
 * @param {Row} row
 * @returns {import("../../../../contract.ts").InstallChoice}
 */
const choiceOf = (row) => ({
  granted: Array.isArray(row.granted) ? row.granted.filter((entry) => typeof entry === "string") : [],
  start: row.start === true,
  notifications: row.notifications === true,
});

/** @type {Source<import("../../../../contract.ts").Installed[]>} */
const installedSource = {
  load: () => backend().call.installedApps(),
  event: "installed",
  models: {
    installed: {
      rows: (list) => rows(list),
      insert: (row) => {
        const { granted: _granted, start: _start, notifications: _notifications, addedAt: _added, updatedAt: _updated, ...app } = row;
        return backend().call.installApp(/** @type {import("../../../../contract.ts").App} */ (/** @type {unknown} */ (app)), choiceOf(row));
      },
      update: (id, _patch, row) => backend().call.updateInstalled(id, choiceOf(row)),
      remove: (id) => backend().call.uninstallApp(id),
    },
  },
};

/**
 * A source as the adapter holds it, whatever its state's type.
 * @template S
 * @param {Source<S>} source
 * @returns {Source<unknown>}
 */
const held = (source) => /** @type {Source<unknown>} */ (/** @type {unknown} */ (source));

/**
 * Every source, by name. A model belongs to one source.
 * @type {Record<string, Source<unknown>>}
 */
export const SOURCES = {
  tasks: held(tasksSource),
  contacts: held(contactsSource),
  calls: held(callsSource),
  conversations: held(conversationsSource),
  photos: held(photosSource),
  music: held(musicSource),
  installed: held(installedSource),
};

/**
 * The source a model reads from, by the model's name.
 * @param {string} model
 * @returns {{ name: string, source: Source<unknown>, entry: ModelSource<unknown> }}
 */
const sourceOf = (model) => {
  for (const [name, source] of Object.entries(SOURCES)) {
    const entry = source.models[model];
    if (entry !== undefined) return { name, source, entry };
  }
  throw new Error("the device store has no model " + model);
};

class Kept {
  /** @type {Map<string, unknown>} */
  states = new Map();
  /** @type {Map<string, Promise<unknown>>} */
  loading = new Map();
  /** @type {Array<() => void>} */
  stops = [];
}

/** @type {Kept} */
let kept = new Kept();

/**
 * Announces that every model of `name` (but `except`) has new rows.
 * @param {string} name
 * @param {string} [except]
 */
const announce = (name, except) => {
  const source = SOURCES[name];
  if (source === undefined) return;
  for (const model of Object.keys(source.models)) if (model !== except) modelChanged.emit({ model, action: "sync" });
};

/**
 * Takes a state the backend answered for source `name` (an action's answer, or an event's) and
 * announces it to every model the source feeds.
 * @param {string} name
 * @param {unknown} state
 */
export const acceptState = (name, state) => {
  if (SOURCES[name] === undefined) throw new Error("the device store has no source " + name);
  kept.states.set(name, state);
  announce(name);
};

/**
 * The state of source `name`, loaded the first time it is read.
 * @param {string} name
 * @param {Source<unknown>} source
 * @returns {Promise<unknown>}
 */
const stateOf = (name, source) => {
  if (kept.states.has(name)) return Promise.resolve(kept.states.get(name));
  const pending = kept.loading.get(name);
  if (pending !== undefined) return pending;
  const load = source.load().then((state) => {
    kept.loading.delete(name);
    if (!kept.states.has(name)) kept.states.set(name, state);
    return kept.states.get(name);
  }, (error) => {
    kept.loading.delete(name);
    throw error;
  });
  kept.loading.set(name, load);
  return load;
};

/**
 * The rows of `model` now.
 * @param {string} model
 * @returns {Promise<Row[]>}
 */
const rowsOf = async (model) => {
  const { name, source, entry } = sourceOf(model);
  return entry.rows(await stateOf(name, source));
};

/**
 * Runs a write of `model` and keeps the state it answers; the store announces the model's own
 * change, so only the source's other models are announced here.
 * @param {string} model
 * @param {(entry: ModelSource<unknown>) => Promise<unknown> | undefined} write
 * @returns {Promise<Row[]>} the model's rows after the write
 */
const written = async (model, write) => {
  const { name, source, entry } = sourceOf(model);
  await stateOf(name, source);
  const answer = write(entry);
  if (answer === undefined) throw new Error("the device store cannot write " + model);
  const state = await answer;
  kept.states.set(name, state);
  announce(name, model);
  return entry.rows(state);
};

/**
 * @param {unknown} id
 * @returns {string}
 */
const idText = (id) => String(id);

/** The `carlos` storage adapter: the store's reads and writes over the sources above. */
export const DeviceAdapter = /** @type {StorageAdapter} */ ({
  async init() {
    kept = new Kept();
    for (const [name, source] of Object.entries(SOURCES)) {
      if (source.event === undefined) continue;
      const on = /** @type {(event: string, fn: (value: unknown) => void) => () => void} */ (backend().on);
      const fold = source.fold;
      kept.stops.push(on(source.event, (value) => {
        if (fold === undefined) acceptState(name, value);
        else if (kept.states.has(name)) acceptState(name, fold(kept.states.get(name), value));
      }));
    }
  },

  /** @param {string} model @param {string | number} id */
  async get(model, id) {
    const found = (await rowsOf(model)).find((row) => idText(row.id) === idText(id));
    return found ?? null;
  },

  /** @param {string} model @param {QueryOptions | undefined} options @returns {Promise<QueryPage>} */
  async query(model, options) {
    const result = buildQueryResult(await rowsOf(model), options ?? {});
    return { rows: result.items, total: result.total };
  },

  /** @param {string} model @param {WhereClause | undefined} where */
  async count(model, where) {
    return buildQueryResult(await rowsOf(model), where === undefined ? {} : { where }).total;
  },

  /** @param {string} model @param {Row} row */
  async insert(model, row) {
    const before = new Set((await rowsOf(model)).map((entry) => idText(entry.id)));
    const after = await written(model, (entry) => entry.insert?.(row));
    const added = after.find((entry) => !before.has(idText(entry.id)));
    if (added === undefined) throw new Error("the backend added no " + model);
    return added;
  },

  /** @param {string} model @param {Row} row @param {{ patch?: Row }} [options] */
  async update(model, row, options) {
    const id = idText(row.id);
    const patch = options?.patch ?? row;
    const after = await written(model, (entry) => entry.update?.(id, patch, row));
    const updated = after.find((entry) => idText(entry.id) === id);
    if (updated === undefined) throw new Error("the backend has no " + model + " " + id);
    return updated;
  },

  /** @param {string} model @param {string | number} id */
  async delete(model, id) {
    await written(model, (entry) => entry.remove?.(idText(id)));
    return true;
  },

  /** @param {string} model */
  invalidate(model) {
    kept.states.delete(sourceOf(model).name);
  },

  async close() {
    for (const stop of kept.stops) stop();
    kept = new Kept();
  },
});

/** The `carlos` adapter type: a store of it reaches the backend through `DeviceAdapter`. */
export class DeviceAdapterType extends AdapterType {
  name = "carlos";

  /**
   * @param {App} app
   * @param {string} store
   * @param {string} _at
   * @param {Record<string, ModelSchema>} models
   * @param {boolean} main
   * @returns {Promise<StorageAdapter>}
   */
  open(app, store, _at, models, main) {
    if (!hasAdapter("carlos")) registerStorageAdapter("carlos", DeviceAdapter);
    const db = createAdapter("carlos", { name: app.name + ":" + store, models, isDefaultAdapter: main });
    return db.init().then(() => db);
  }
}

registerAdapterType(new DeviceAdapterType());
