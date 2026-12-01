import { Controller } from "@lightstart/light/controller/class";
import { computed, signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import { COLORS, nextOf, openCount, planCandidates, projectSummary, tasksOf, todayString, tomorrowString } from "../lib/tasks.js";
import windows from "./windows.js";

/** @import { DutyInput, TasksState } from "../../../contract.ts" */

/** @typedef {"today" | "projects" | "duties" | "project"} TasksView */
/** @typedef {"add" | "plan" | "newProject" | "edit" | "delete" | "duty" | "lock"} SheetKind */
/** @typedef {"today" | "tomorrow" | "none"} AddWhen */

/**
 * The sheet an app bar command opens. Every field is present so a sheet can be patched by name.
 * @typedef {{
 *   kind: SheetKind,
 *   project: string | null,
 *   when: AddWhen,
 *   title: string,
 *   time: string,
 *   name: string,
 *   color: string,
 *   days: number[],
 *   projectId: string,
 * }} Sheet
 */

/** @type {TasksState} */
const EMPTY = { projects: [], tasks: [], duties: [], today: [], done: 0, total: 0 };

/**
 * @param {SheetKind} kind
 * @returns {Sheet}
 */
const emptySheet = (kind) => ({
  kind,
  project: null,
  when: "today",
  title: "",
  time: "",
  name: "",
  color: COLORS[0] ?? "#4f46e5",
  days: [0, 1, 2, 3, 4, 5, 6],
  projectId: "",
});

/**
 * @param {unknown} error
 * @returns {string}
 */
const messageOf = (error) => (error instanceof Error ? error.message : String(error));

class Tasks extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<TasksState>} */
  state = signal(EMPTY);
  /** @type {import("@lightstart/light/signals").Signal<TasksView>} */
  view = signal(/** @type {TasksView} */ ("today"));
  /** @type {import("@lightstart/light/signals").Signal<string | null>} */
  currentProject = signal(/** @type {string | null} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<Sheet | null>} */
  sheet = signal(/** @type {Sheet | null} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<string>} */
  sheetError = signal("");

  active = false;

  today = computed(() => this.state.value.today);
  tasks = computed(() => this.state.value.tasks);
  duties = computed(() => this.state.value.duties);
  done = computed(() => this.state.value.done);
  total = computed(() => this.state.value.total);
  projects = computed(() => this.state.value.projects.map((project) => projectSummary(project, this.state.value.tasks)));

  constructor() {
    super("tasks");
  }

  connected() {
    this.$own(backend().on("tasks", (next) => this.apply(next)));
    this.$own(windows.onBack("tasks", () => this.back()));
    return this.reload();
  }

  /**
   * @returns {boolean}
   */
  back() {
    if (!this.active) return false;
    if (this.sheet.value !== null) {
      this.closeSheet();
      return true;
    }
    if (this.view.value === "project") {
      this.view.value = "projects";
      this.currentProject.value = null;
      return true;
    }
    return false;
  }

  /**
   * @returns {Promise<void>}
   */
  async reload() {
    try {
      this.apply(await backend().call.tasks());
    } catch {}
  }

  /** @param {TasksState} next */
  apply(next) {
    if (typeof next !== "object" || next === null || !Array.isArray(next.projects)) return;
    this.state.value = next;
  }

  attach() {
    if (this.active) return;
    this.active = true;
    void this.reload();
  }

  detach() {
    this.active = false;
    this.sheet.value = null;
    this.sheetError.value = "";
    this.view.value = "today";
    this.currentProject.value = null;
  }

  /** @param {TasksView} next */
  setView(next) {
    this.view.value = next;
    if (next !== "project") this.currentProject.value = null;
  }

  /**
   * Opens Tasks at a project, bringing the window forward when it is already open.
   * @param {string} projectId
   */
  openProject(projectId) {
    this.showProject(projectId);
    windows.open("tasks");
  }

  /** @param {string} projectId */
  showProject(projectId) {
    this.view.value = "project";
    this.currentProject.value = projectId;
  }

  /** @param {string} id */
  projectById(id) {
    return this.state.value.projects.find((project) => project.id === id) ?? null;
  }

  /** @param {string} id */
  tasksOf(id) {
    return tasksOf(this.state.value.tasks, id);
  }

  /** @param {string} id */
  openCount(id) {
    return openCount(this.state.value.tasks, id);
  }

  /** @param {string} id */
  nextOf(id) {
    return nextOf(this.state.value.tasks, id);
  }

  planCandidates() {
    return planCandidates(this.state.value.tasks, todayString());
  }

  /**
   * Toggles a row of Today, which can be a task or a duty.
   * @param {string} itemId
   */
  toggle(itemId) {
    const item = this.state.value.today.find((entry) => entry.id === itemId);
    if (item === undefined) return;
    void this.request(item.kind === "duty" ? backend().call.toggleDuty(itemId) : backend().call.toggleTask(itemId));
  }

  /**
   * Adds a task for today, as Start's quick add does.
   * @param {string} title
   * @param {string | null} [projectId]
   * @returns {Promise<void>}
   */
  async add(title, projectId = null) {
    const clean = title.trim();
    if (clean.length === 0) return;
    try {
      this.apply(await backend().call.addTask({ title: clean, project: projectId, due: todayString(), today: true }));
    } catch {}
  }

  /**
   * @param {Promise<TasksState>} call
   */
  request(call) {
    void Promise.resolve(call).then((next) => this.apply(next), () => {});
  }

  /** @param {string} id */
  toggleTask(id) {
    this.request(backend().call.toggleTask(id));
  }

  /** @param {string} id */
  toggleDuty(id) {
    this.request(backend().call.toggleDuty(id));
  }

  /** @param {Sheet} sheet */
  openSheet(sheet) {
    this.sheetError.value = "";
    this.sheet.value = sheet;
  }

  closeSheet() {
    this.sheet.value = null;
    this.sheetError.value = "";
  }

  /** @param {Partial<Sheet>} patch */
  setSheet(patch) {
    const sheet = this.sheet.value;
    if (sheet !== null) this.sheet.value = { ...sheet, ...patch };
  }

  /** @param {number} day */
  toggleDay(day) {
    const sheet = this.sheet.value;
    if (sheet === null) return;
    const days = sheet.days.includes(day) ? sheet.days.filter((value) => value !== day) : [...sheet.days, day].sort((left, right) => left - right);
    this.sheet.value = { ...sheet, days };
  }

  /** @param {string | null} [projectId] */
  openAddSheet(projectId = null) {
    this.openSheet({ ...emptySheet("add"), project: projectId });
  }

  openPlanSheet() {
    this.openSheet(emptySheet("plan"));
  }

  openProjectSheet() {
    this.openSheet(emptySheet("newProject"));
  }

  /** @param {string} projectId */
  openEditSheet(projectId) {
    const project = this.projectById(projectId);
    if (project === null) return;
    this.openSheet({ ...emptySheet("edit"), projectId, name: project.name, color: project.color });
  }

  /** @param {string} projectId */
  openDeleteSheet(projectId) {
    this.openSheet({ ...emptySheet("delete"), projectId });
  }

  openDutySheet() {
    this.openSheet(emptySheet("duty"));
  }

  /** @param {string} projectId */
  openLockSheet(projectId) {
    this.openSheet({ ...emptySheet("lock"), projectId });
  }

  async submitAdd() {
    const sheet = this.sheet.value;
    if (sheet === null) return;
    const title = sheet.title.trim();
    if (title.length === 0) return;
    const input = {
      title,
      project: sheet.project,
      time: sheet.time.trim().length > 0 ? sheet.time.trim() : null,
      due: sheet.when === "today" ? todayString() : sheet.when === "tomorrow" ? tomorrowString() : null,
      today: sheet.when === "today",
    };
    try {
      this.apply(await backend().call.addTask(input));
      this.closeSheet();
    } catch (error) {
      this.sheetError.value = messageOf(error);
    }
  }

  async submitProject() {
    const sheet = this.sheet.value;
    if (sheet === null) return;
    const name = sheet.name.trim();
    if (name.length === 0) return;
    try {
      if (sheet.kind === "edit") this.apply(await backend().call.updateProject(sheet.projectId, { name, color: sheet.color }));
      else this.apply(await backend().call.addProject({ name, color: sheet.color }));
      this.closeSheet();
    } catch (error) {
      this.sheetError.value = messageOf(error);
    }
  }

  async submitDuty() {
    const sheet = this.sheet.value;
    if (sheet === null) return;
    const title = sheet.title.trim();
    if (title.length === 0) return;
    /** @type {DutyInput} */
    const input = { title, days: [...sheet.days].sort((left, right) => left - right), time: sheet.time.trim().length > 0 ? sheet.time.trim() : null };
    try {
      this.apply(await backend().call.addDuty(input));
      this.closeSheet();
    } catch (error) {
      this.sheetError.value = messageOf(error);
    }
  }

  /** @param {string} id */
  async planTask(id) {
    try {
      this.apply(await backend().call.updateTask(id, { today: true }));
    } catch (error) {
      this.sheetError.value = messageOf(error);
    }
  }

  async confirmDelete() {
    const sheet = this.sheet.value;
    if (sheet === null) return;
    const id = sheet.projectId;
    try {
      this.apply(await backend().call.deleteProject(id));
      this.closeSheet();
      if (this.currentProject.value === id) {
        this.view.value = "projects";
        this.currentProject.value = null;
      }
    } catch (error) {
      this.sheetError.value = messageOf(error);
    }
  }

  /** @param {"titles" | "counts" | "hidden"} lock */
  async setLock(lock) {
    const sheet = this.sheet.value;
    if (sheet === null) return;
    try {
      this.apply(await backend().call.updateProject(sheet.projectId, { lock }));
      this.closeSheet();
    } catch (error) {
      this.sheetError.value = messageOf(error);
    }
  }
}

export default new Tasks();
