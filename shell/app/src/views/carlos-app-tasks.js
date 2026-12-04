import View from "@lightstart/light";
import { html, nothing, svg } from "@lightstart/light/html";
import tasks from "../controllers/tasks.js";
import { COLORS, LOCK_WORDS, WEEKDAYS, daysWords, timeOf, todayString } from "../lib/tasks.js";

/** @import { Duty, Task, TodayItem } from "../../../contract.ts" */

/**
 * @param {Event} event
 * @returns {string}
 */
const inputValue = (event) => (event.target instanceof HTMLInputElement ? event.target.value : "");

const checkIcon = () => svg`<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16"><path d="M5 12.5l4.5 4.5L19 7"></path></svg>`;

class TasksApp extends View {
  connected() {
    tasks.attach();
    return null;
  }

  disconnected() {
    tasks.detach();
    return null;
  }

  /** @param {TodayItem} item */
  box(item) {
    return html`
      <button slot="leading" type="button" class="tasks-box" aria-label=${item.done ? "Done" : "Mark done"} @click=${(/** @type {Event} */ event) => { event.stopPropagation(); tasks.toggle(item.id); }}>${item.done ? checkIcon() : nothing}</button>
    `;
  }

  /**
   * @param {{ kind?: "task" | "duty", time: string | null, project?: string | null }} item
   * @param {boolean} showProject
   */
  meta(item, showProject) {
    const time = timeOf(item.time);
    const project = showProject && typeof item.project === "string" ? tasks.projectById(item.project) : null;
    return html`
      <span slot="trailing" class="tasks-tm">
        ${item.kind === "duty" && time !== null ? html`<lc-icon name="os-repeat"></lc-icon>` : nothing}
        ${time !== null ? html`<span>${time}</span>` : project !== null ? html`<span class="tasks-dot" style=${"background:" + project.color}></span><span>${project.name}</span>` : nothing}
      </span>
    `;
  }

  /** @param {TodayItem} item */
  todayRow(item) {
    return html`<lc-list-row static class=${item.done ? "done" : ""} label=${item.title}>${this.box(item)}${this.meta(item, true)}</lc-list-row>`;
  }

  /** @param {Task} task */
  taskRow(task) {
    return html`<lc-list-row static class=${task.done ? "done" : ""} label=${task.title}>${this.box({ ...task, kind: "task" })}${this.meta({ ...task, kind: "task" }, false)}</lc-list-row>`;
  }

  /** @param {Duty} duty */
  dutyRow(duty) {
    const done = duty.doneOn === todayString();
    let caption = daysWords(duty.days);
    if (duty.time !== null && duty.time !== undefined && duty.time !== "") caption += " \u00b7 " + duty.time;
    caption += " \u00b7 " + String(duty.streak) + (duty.streak === 1 ? " day" : " days") + " in a row";
    return html`
      <lc-list-row static class=${done ? "done" : ""} label=${duty.title} hint=${caption}>
        ${this.box({ kind: "duty", id: duty.id, title: duty.title, time: duty.time, project: null, done })}
      </lc-list-row>
    `;
  }

  /** @param {{ id: string, name: string, color: string, lock: string, open: number }} project */
  projectRow(project) {
    const next = tasks.nextOf(project.id);
    return html`
      <lc-list-row class="tasks-prow" label=${project.name} hint=${next.length > 0 ? "next: " + next : "nothing open"} @select=${() => tasks.showProject(project.id)}>
        <span slot="leading" class="tasks-psq" style=${"background:" + project.color}>${project.open}</span>
        <span slot="trailing" class="tasks-projlock"><lc-icon name="os-lock"></lc-icon><span>${project.lock}</span></span>
      </lc-list-row>
    `;
  }

  /**
   * @param {string} glyph
   * @param {string} short
   * @param {string} long
   * @param {boolean} primary
   * @param {() => void} action
   */
  command(glyph, short, long, primary, action) {
    return html`
      <button type="button" class=${"tasks-cmd" + (primary ? " primary" : "")} aria-label=${long} @click=${action}>
        <span class="ring"><lc-icon name=${"os-" + (glyph)}></lc-icon></span>
        <span class="tasks-cmd-short">${short}</span>
        <span class="tasks-cmd-long">${long}</span>
      </button>
    `;
  }

  cmdbar() {
    const view = tasks.view.value;
    if (view === "today")
      return html`${this.command("plus", "add", "Add task", true, () => tasks.openAddSheet(null))}${this.command("list", "plan", "Plan the day", false, () => tasks.openPlanSheet())}`;

    if (view === "projects")
      return this.command("plus", "new project", "New project", true, () => tasks.openProjectSheet());

    if (view === "duties")
      return this.command("plus", "add duty", "Add duty", true, () => tasks.openDutySheet());

    const id = tasks.currentProject.value;
    if (view === "project" && id !== null)
      return html`${this.command("plus", "add", "Add task", true, () => tasks.openAddSheet(id))}${this.command("settings", "edit", "Edit", false, () => tasks.openEditSheet(id))}`;

    return nothing;
  }

  /**
   * @param {import("@lightstart/light/html").TemplateValue} glyph
   * @param {string} label
   * @param {boolean} selected
   * @param {() => void} action
   */
  navItem(glyph, label, selected, action) {
    return html`<button type="button" class=${"tasks-navitem" + (selected ? " on" : "")} @click=${action}>${glyph}<span>${label}</span></button>`;
  }

  nav() {
    const view = tasks.view.value;
    return html`
      ${this.navItem(html`<lc-icon name="os-sun"></lc-icon>`, "Today", view === "today", () => tasks.setView("today"))}
      ${this.navItem(html`<lc-icon name="os-list"></lc-icon>`, "Projects", view === "projects", () => tasks.setView("projects"))}
      ${this.navItem(html`<lc-icon name="os-repeat"></lc-icon>`, "Duties", view === "duties", () => tasks.setView("duties"))}
      <div class="tasks-navlabel">Projects</div>
      ${tasks.projects.value.map((project) => html`
        <button type="button" class=${"tasks-navitem tasks-navproject" + (view === "project" && tasks.currentProject.value === project.id ? " on" : "")} @click=${() => tasks.showProject(project.id)}>
          <span class="tasks-dot" style=${"background:" + project.color}></span>
          <span class="tasks-grow">${project.name}</span>
          <span class="tasks-caption">${project.open}</span>
        </button>
      `)}
    `;
  }

  side() {
    return html`
      <div class="tasks-eyebrow">Projects</div>
      ${tasks.projects.value.map((project) => {
        const next = tasks.nextOf(project.id);
        return html`
          <div class="tasks-pcard" style=${"background:" + project.color} @click=${() => tasks.showProject(project.id)}>
            <div class="tasks-pcard-caption">${project.open + " open" + (next.length > 0 ? " \u00b7 next: " + next : "")}</div>
            <div class="tasks-pcard-name">${project.name}</div>
          </div>
        `;
      })}
    `;
  }

  progress() {
    const total = tasks.total.value;
    const done = tasks.done.value;
    return html`
      <span class="tasks-bar"><i style=${"width:" + (total > 0 ? Math.round((done / total) * 100) : 0) + "%"}></i></span>
      <span>${done + " of " + total + " done"}</span>
    `;
  }

  head() {
    const view = tasks.view.value;
    const rootView = view === "today" || view === "projects" || view === "duties";
    return html`
      <div class="tasks-head" ?hidden=${!rootView}>
        ${rootView ? html`
          <div class="tasks-eyebrow">Tasks</div>
          <div class="tasks-pivots">
            <button type="button" class=${"tasks-pivot" + (view === "today" ? " on" : "")} @click=${() => tasks.setView("today")}>today</button>
            <button type="button" class=${"tasks-pivot" + (view === "projects" ? " on" : "")} @click=${() => tasks.setView("projects")}>projects</button>
            <button type="button" class=${"tasks-pivot" + (view === "duties" ? " on" : "")} @click=${() => tasks.setView("duties")}>duties</button>
          </div>
        ` : nothing}
      </div>
    `;
  }

  phead() {
    const project = tasks.view.value === "project" && tasks.currentProject.value !== null ? tasks.projectById(tasks.currentProject.value) : null;
    if (project === null) return html`<div class="tasks-phead" ?hidden=${true}></div>`;
    const items = tasks.tasksOf(project.id);
    const open = items.filter((task) => !task.done).length;
    return html`
      <div class="tasks-phead" style=${"background:" + project.color}>
        <div class="tasks-phead-eyebrow">Project</div>
        <div class="tasks-phead-name">${project.name}</div>
        <div class="tasks-phead-caption">${open + " open \u00b7 " + (items.length - open) + " done"}</div>
      </div>
    `;
  }

  content() {
    const view = tasks.view.value;
    if (view === "today") {
      const open = tasks.today.value.filter((item) => !item.done);
      const done = tasks.today.value.filter((item) => item.done);
      return html`
        ${tasks.today.value.length === 0 ? html`<lc-empty-state description="Nothing for today"></lc-empty-state>` : nothing}
        ${open.map((item) => this.todayRow(item))}
        ${done.length > 0 ? html`<div class="tasks-done">Done</div>${done.map((item) => this.todayRow(item))}` : nothing}
      `;
    }
    if (view === "projects")
      return html`
        ${tasks.projects.value.length === 0 ? html`<lc-empty-state description="No projects"></lc-empty-state>` : nothing}
        ${tasks.projects.value.map((project) => this.projectRow(project))}
      `;

    if (view === "duties")
      return html`
        ${tasks.duties.value.length === 0 ? html`<lc-empty-state description="No duties"></lc-empty-state>` : nothing}
        ${tasks.duties.value.map((duty) => this.dutyRow(duty))}
      `;

    const id = tasks.currentProject.value;
    if (view === "project" && id !== null) {
      const items = tasks.tasksOf(id);
      const done = items.filter((task) => task.done).length;
      const open = items.filter((task) => !task.done);
      const project = tasks.projectById(id);
      if (project === null) return nothing;
      return html`
        ${open.map((task) => this.taskRow(task))}
        <lc-list-row static class="tasks-donerow" label=${done + " done"}>
          <span slot="leading" class="tasks-doneicon">${checkIcon()}</span>
        </lc-list-row>
        <lc-list-row class="tasks-lockrow" label="On the lock screen" @select=${() => tasks.openLockSheet(id)}>
          <lc-icon slot="leading" name="os-lock"></lc-icon>
          <span slot="trailing" class="tasks-tm">${LOCK_WORDS[project.lock] ?? project.lock}<lc-icon name="os-chevron"></lc-icon></span>
        </lc-list-row>
      `;
    }
    return nothing;
  }

  /**
   * @param {Array<{ id: string | null, name: string, color: string | null }>} entries
   * @param {string | null} selected
   * @param {(id: string | null) => void} action
   */
  chips(entries, selected, action) {
    return entries.map((entry) => html`
      <button type="button" class=${"tasks-chip" + (entry.id === selected ? " on" : "")} aria-label=${entry.name} @click=${() => action(entry.id)}>
        ${entry.color !== null ? html`<span class="tasks-dot" style=${"background:" + entry.color}></span>` : nothing}
        <span>${entry.name}</span>
      </button>
    `);
  }

  sheetError() {
    return tasks.sheetError.value.length > 0 ? html`<div class="tasks-error">${tasks.sheetError.value}</div>` : nothing;
  }

  /**
   * @param {{ label: string, action: () => void } | null} cancel
   * @param {{ label: string, action: () => void, danger?: boolean }} confirm
   */
  actions(cancel, confirm) {
    return html`
      <div class="tasks-actions">
        ${cancel !== null ? html`<button type="button" class="tasks-btn" aria-label=${cancel.label} @click=${cancel.action}><span>${cancel.label}</span></button>` : nothing}
        <button type="button" class=${"tasks-btn" + (confirm.danger === true ? " danger" : " primary")} aria-label=${confirm.label} @click=${confirm.action}><span>${confirm.label}</span></button>
      </div>
    `;
  }

  sheetBody() {
    const sheet = tasks.sheet.value;
    if (sheet === null) return nothing;
    if (sheet.kind === "add") {
      const whens = /** @type {Array<["today" | "tomorrow" | "none", string]>} */ ([["today", "Today"], ["tomorrow", "Tomorrow"], ["none", "No date"]]);
      const projects = [{ id: /** @type {string | null} */ (null), name: "Inbox", color: /** @type {string | null} */ (null) }, ...tasks.projects.value.map((project) => ({ id: /** @type {string | null} */ (project.id), name: project.name, color: /** @type {string | null} */ (project.color) }))];
      return html`
        <div class="tasks-grip"></div>
        <div class="tasks-sheet-title">Add a task</div>
        <input type="text" class="tasks-field" spellcheck="false" autocomplete="off" placeholder="Title" aria-label="Title" .value=${sheet.title} @input=${(/** @type {Event} */ event) => tasks.setSheet({ title: inputValue(event) })}>
        <input type="text" class="tasks-field" spellcheck="false" autocomplete="off" placeholder="Time" aria-label="Time, HH:MM" .value=${sheet.time} @input=${(/** @type {Event} */ event) => tasks.setSheet({ time: inputValue(event) })}>
        <div class="tasks-eyebrow">When</div>
        <div class="tasks-chips">
          ${whens.map(([id, label]) => html`<button type="button" class=${"tasks-chip" + (sheet.when === id ? " on" : "")} aria-label=${label} @click=${() => tasks.setSheet({ when: id })}><span>${label}</span></button>`)}
        </div>
        <div class="tasks-eyebrow">Project</div>
        <div class="tasks-chips">${this.chips(projects, sheet.project, (id) => tasks.setSheet({ project: typeof id === "string" ? id : null }))}</div>
        ${this.sheetError()}
        ${this.actions({ label: "Cancel", action: () => tasks.closeSheet() }, { label: "Add", action: () => void tasks.submitAdd() })}
      `;
    }
    if (sheet.kind === "plan") {
      const candidates = tasks.planCandidates();
      return html`
        <div class="tasks-grip"></div>
        <div class="tasks-sheet-title">Plan the day</div>
        <div class="tasks-sheet-caption">Open tasks in your projects, not planned for today.</div>
        ${candidates.length === 0 ? html`<lc-empty-state description="Nothing left to plan"></lc-empty-state>` : candidates.map((task) => {
          const project = task.project !== null ? tasks.projectById(task.project) : null;
          return html`
            <lc-list-row class="tasks-planrow" label=${task.title} hint=${project === null ? "Inbox" : project.name} @select=${() => void tasks.planTask(task.id)}>
              <span slot="leading" class="tasks-dot" style=${"background:" + (project === null ? "var(--text-muted)" : project.color)}></span>
            </lc-list-row>
          `;
        })}
      `;
    }
    if (sheet.kind === "newProject" || sheet.kind === "edit") {
      const editing = sheet.kind === "edit";
      return html`
        <div class="tasks-grip"></div>
        <div class="tasks-sheet-title">${editing ? "Edit project" : "New project"}</div>
        <input type="text" class="tasks-field" spellcheck="false" autocomplete="off" placeholder="Name" aria-label="Project name" .value=${sheet.name} @input=${(/** @type {Event} */ event) => tasks.setSheet({ name: inputValue(event) })}>
        <div class="tasks-chips">
          ${COLORS.map((value) => html`<button type="button" class=${"tasks-swatch" + (value.toLowerCase() === sheet.color.toLowerCase() ? " on" : "")} aria-label=${value} style=${"background:" + value} @click=${() => tasks.setSheet({ color: value })}></button>`)}
        </div>
        ${this.sheetError()}
        ${editing
          ? this.actions(
            { label: "Cancel", action: () => tasks.closeSheet() },
            { label: "Save", action: () => void tasks.submitProject() },
          )
          : this.actions(
            { label: "Cancel", action: () => tasks.closeSheet() },
            { label: "Add project", action: () => void tasks.submitProject() },
          )}
        ${editing ? html`<div class="tasks-actions"><button type="button" class="tasks-btn danger" aria-label="Delete" @click=${() => tasks.openDeleteSheet(sheet.projectId)}><span>Delete</span></button></div>` : nothing}
      `;
    }
    if (sheet.kind === "delete") {
      const project = tasks.projectById(sheet.projectId);
      return html`
        <div class="tasks-grip"></div>
        <div class="tasks-sheet-title">Delete \u201c${project === null ? "" : project.name}\u201d?</div>
        <div class="tasks-sheet-caption">Its tasks stay, with no project.</div>
        <div class="tasks-actions">
          <button type="button" class="tasks-btn" aria-label="Cancel" @click=${() => tasks.openEditSheet(sheet.projectId)}><span>Cancel</span></button>
          <button type="button" class="tasks-btn danger" aria-label="Delete" @click=${() => void tasks.confirmDelete()}><span>Delete</span></button>
        </div>
      `;
    }
    if (sheet.kind === "duty")
      return html`
        <div class="tasks-grip"></div>
        <div class="tasks-sheet-title">Add a duty</div>
        <input type="text" class="tasks-field" spellcheck="false" autocomplete="off" placeholder="Title" aria-label="Title" .value=${sheet.title} @input=${(/** @type {Event} */ event) => tasks.setSheet({ title: inputValue(event) })}>
        <input type="text" class="tasks-field" spellcheck="false" autocomplete="off" placeholder="Time" aria-label="Time, HH:MM" .value=${sheet.time} @input=${(/** @type {Event} */ event) => tasks.setSheet({ time: inputValue(event) })}>
        <div class="tasks-eyebrow">Days</div>
        <div class="tasks-chips">
          ${WEEKDAYS.map((label, day) => html`<button type="button" class=${"tasks-chip" + (sheet.days.includes(day) ? " on" : "")} aria-label=${label} @click=${() => tasks.toggleDay(day)}><span>${label}</span></button>`)}
        </div>
        ${this.sheetError()}
        ${this.actions({ label: "Cancel", action: () => tasks.closeSheet() }, { label: "Add duty", action: () => void tasks.submitDuty() })}
      `;

    const project = tasks.projectById(sheet.projectId);
    const choices = /** @type {Array<["titles" | "counts" | "hidden", string, string]>} */ ([
      ["titles", "Titles", "The open count, and the next task by its name"],
      ["counts", "Counts", "Only how many are open"],
      ["hidden", "Hidden", "Nothing of this project"],
    ]);
    return html`
      <div class="tasks-grip"></div>
      <div class="tasks-sheet-title">On the lock screen</div>
      <div class="tasks-sheet-caption">Anyone holding the phone can see the lock screen.</div>
      ${choices.map(([id, title, caption]) => html`
        <lc-list-row class="tasks-optrow" label=${title} hint=${caption} @select=${() => void tasks.setLock(id)}>
          <span slot="trailing" class=${"tasks-radio" + (project !== null && project.lock === id ? " on" : "")}></span>
        </lc-list-row>
      `)}
    `;
  }

  render() {
    const view = tasks.view.value;
    return html`
      <div class="tasks-app" data-view=${view}>
        <div class="tasks-cmdbar">${this.cmdbar()}</div>
        <div class="tasks-body">
          <div class="tasks-nav">${this.nav()}</div>
          <div class="tasks-main">
            ${this.head()}
            ${this.phead()}
            <div class="tasks-title" ?hidden=${view !== "today"}>today</div>
            <div class="tasks-progress" ?hidden=${view !== "today"}>${this.progress()}</div>
            <div class="tasks-content" data-cascade>${this.content()}</div>
          </div>
          <aside class="tasks-side">${this.side()}</aside>
        </div>
        ${tasks.sheet.value === null ? nothing : html`
          <div class="tasks-overlay">
            <div class="tasks-scrim" @click=${() => tasks.closeSheet()}></div>
            <div class="tasks-sheet">${this.sheetBody()}</div>
          </div>
        `}
      </div>
    `;
  }
}

View.register("carlos-app-tasks", TasksApp);
