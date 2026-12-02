import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { navigate } from "@lightstart/app/web";
import notes from "../controllers/notes.js";

class NoteEditor extends View.props({ id: "" }) {
  /**
   * Save as the person types.
   * @param {Event} event
   */
  input(event) {
    const area = event.currentTarget;
    if (!(area instanceof HTMLTextAreaElement)) return;
    void notes.save(this.id, area.value);
  }

  async remove() {
    const note = notes.find(this.id);
    if (note === null) return;
    if (!window.confirm(`Delete "${notes.titleOf(note)}"?`)) return;
    await notes.remove(this.id);
    navigate("/");
  }

  render() {
    const ready = notes.ready.value;
    const note = notes.find(this.id);
    if (note === null)
      return html`<p class="empty">${ready ? "This note is not here." : "Loading…"}</p>`;
    return html`
      <div class="editor">
        <textarea
          class="note-text"
          aria-label="Note"
          placeholder="Write a note…"
          .value=${note.text}
          @input=${(event) => this.input(/** @type {Event} */ (event))}
        ></textarea>
        <div class="editor-actions">
          <button class="delete" @click=${() => this.remove()}>Delete</button>
        </div>
      </div>
    `;
  }
}

View.register("note-editor", NoteEditor);
