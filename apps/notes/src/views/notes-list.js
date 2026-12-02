import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { navigate } from "@lightstart/app/web";
import notes from "../controllers/notes.js";

class NotesList extends View {
  /**
   * When a note last changed: today's time, else its date.
   * @param {number} updated
   * @returns {string}
   */
  when(updated) {
    const date = new Date(updated);
    const now = new Date();
    if (date.toDateString() === now.toDateString())
      return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  render() {
    const rows = notes.rows.value;
    return html`
      <div class="list">
        ${rows.length === 0
          ? html`<p class="empty">No notes yet. Tap New to write one.</p>`
          : rows.map(
              (row) => html`
                <button class="note" @click=${() => navigate(`/note/${row.id}`)}>
                  <span class="note-title">${notes.titleOf(row)}</span>
                  <span class="note-when">${this.when(row.updated)}</span>
                </button>
              `,
            )}
      </div>
    `;
  }
}

View.register("notes-list", NotesList);
