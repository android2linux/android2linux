import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import navigation, { LAYER } from "./navigation.js";
import notifications from "./notifications.js";
import start from "./start.js";
import store from "./store.js";
import system from "./system.js";
import windows from "./windows.js";
import { backend } from "../lib/backend/index.js";
import { readTask } from "../lib/search.js";

/** @import { App } from "../../../contract.ts" */

/** @typedef {{ id: string, name: string, color: string }} SearchProject */

class Search extends Controller {
  shown = signal(false);
  query = signal("");
  /** The project a new task goes to; null is the Inbox. @type {import("@lightstart/light/signals").Signal<string | null>} */
  selected = signal(/** @type {string | null} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<SearchProject[]>} */
  projects = signal(/** @type {SearchProject[]} */ ([]));
  _projectsLoaded = false;
  /** @type {(() => void) | null} */
  _layer = null;

  constructor() {
    super("search");
  }

  connected() {
    this.$own(() => this._layer?.());
    return null;
  }

  open() {
    if (system.size.value !== "compact") return;
    this.query.value = "";
    this.selected.value = null;
    this.shown.value = true;
    this._layer?.();
    this._layer = navigation.layer({
      priority: LAYER.search,
      back: () => {
        if (!this.shown.value) return false;
        this.close();
        return true;
      },
      home: () => this.close(),
    });
    void this.loadProjects();
    void store.enter();
  }

  close() {
    this.shown.value = false;
    this._layer?.();
    this._layer = null;
  }

  async loadProjects() {
    if (this._projectsLoaded) return;
    this._projectsLoaded = true;
    try {
      const state = await backend().call.tasks();
      this.projects.value = state.projects.map((project) => ({ id: String(project.id), name: String(project.name), color: String(project.color) }));
    } catch (error) {
      void backend().log("warn", "tasks: " + String(error));
    }
  }

  /** @param {string} text an address or words to search the web for */
  go(text) {
    const value = text.trim();
    if (value.length === 0) return;
    this.close();
    void start.openUrl(value);
  }

  /** @param {string} id */
  launch(id) {
    this.close();
    start.launch(id);
  }

  /**
   * A catalogue app found by search: open the Store on its page with the install sheet raised.
   * @param {App} app
   */
  showInStore(app) {
    this.close();
    windows.open("store");
    store.openApp(app);
    store.openSheet(app);
  }

  /**
   * Adds the phrase as a task, to the chosen project or the Inbox, and says so.
   * @param {string} text
   */
  async addTask(text) {
    const phrase = text.trim();
    if (phrase.length === 0) return;
    const parsed = readTask(phrase);
    const project = this.projects.value.find((entry) => entry.id === this.selected.value) ?? null;
    this.close();
    try {
      await backend().call.addTaskFromText(phrase, project === null ? undefined : project.id);
    } catch (error) {
      void backend().log("warn", "task: " + String(error));
      return;
    }
    notifications.notify({ app: "tasks", appName: "Tasks", title: parsed.title, text: project === null ? "Added to Inbox" : "Added to " + project.name });
  }
}

export default new Search();
