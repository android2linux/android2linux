import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { signal } from "@lightstart/light/signals";
import { navigate } from "@lightstart/app/web";
import notes from "../controllers/notes.js";

class NoteEditor extends View.props({ id: "" }) {
  confirming = signal(false);

  /**
   * Save as the person types.
   * @param {CustomEvent<{ value: string }>} event
   */
  input(event) {
    void notes.save(this.id, event.detail.value);
  }

  /**
   * Ask before deleting: open the sheet, and close it again on Cancel or the scrim.
   * @param {boolean} open
   */
  confirm(open) {
    this.confirming.value = open;
  }

  async remove() {
    this.confirming.value = false;
    await notes.remove(this.id);
    navigate("/");
  }

  render() {
    const ready = notes.ready.value;
    const note = notes.find(this.id);
    const confirming = this.confirming.value;
    if (note === null)
      return html`<lc-empty-state title=${ready ? "This note is not here." : "Loading…"}></lc-empty-state>`;
    return html`
      <div class="editor">
        <lc-textarea
          class="note-text"
          aria-label="Note"
          placeholder="Write a note…"
          resize="none"
          .value=${note.text}
          @input=${(event) => this.input(/** @type {CustomEvent<{ value: string }>} */ (/** @type {unknown} */ (event)))}
        ></lc-textarea>
        <div class="editor-actions">
          <button class="delete" @click=${() => this.confirm(true)}>Delete</button>
        </div>
        <carlos-sheet
          ?open=${confirming}
          title="Delete note?"
          caption=${notes.titleOf(note)}
          grip
          @close=${() => this.confirm(false)}
        >
          <p class="sheet-text">This note will be gone for good.</p>
          <div slot="actions" class="sheet-actions">
            <button class="cancel" @click=${() => this.confirm(false)}>Cancel</button>
            <button class="confirm-delete" @click=${() => this.remove()}>Delete</button>
          </div>
        </carlos-sheet>
      </div>
    `;
  }
}

View.register("note-editor", NoteEditor);
