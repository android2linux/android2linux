/** @file Tasks' desktop side pane: a card for each project, with its open count and next task. */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";
import { nextOf } from "../lib/tasks.js";

/** @import { Task } from "../../../contract.ts" */

/** @typedef {{ id: string, name: string, color: string, lock: "titles" | "counts" | "hidden", open: number }} ProjectSummary */

/** @typedef {{ type: "project", id: string }} SideEvent */

class TasksSide extends View.props({
  projects: /** @type {import("@lightstart/light/types").TypeDefinition<ProjectSummary[]>} */ (T.array({ defaultValue: [] })),
  tasks: /** @type {import("@lightstart/light/types").TypeDefinition<Task[]>} */ (T.array({ defaultValue: [] })),
}) {
  /** @param {ProjectSummary} project */
  _card(project) {
    const next = nextOf(this.tasks, project.id);
    return html`
      <div class="tasks-pcard" style=${"background:" + project.color} @click=${() => this.$emit("carlos-tasks-side", { type: "project", id: project.id })}>
        <div class="tasks-pcard-caption">${project.open + " open" + (next.length > 0 ? " \u00b7 next: " + next : "")}</div>
        <div class="tasks-pcard-name">${project.name}</div>
      </div>
    `;
  }

  render() {
    return html`<div class="tasks-eyebrow">Projects</div>${this.projects.map((project) => this._card(project))}`;
  }
}

View.register("carlos-tasks-side", TasksSide);
