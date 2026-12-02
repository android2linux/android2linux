import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { currentRoute, navigate } from "@lightstart/app/web";
import notes from "../controllers/notes.js";

class AppRoot extends View {
  async newNote() {
    const id = await notes.create();
    navigate(`/note/${id}`);
  }

  render() {
    const editing = currentRoute.value?.name === "note";
    return html`
      <main class="app">
        <header class="topbar">
          ${editing
            ? html`<button class="bar-button back" aria-label="Back" @click=${() => navigate("/")}>Back</button>`
            : html`<span class="bar-spacer"></span>`}
          <h1>${editing ? "Note" : "Notes"}</h1>
          <button class="bar-button" aria-label="New note" @click=${() => this.newNote()}>New</button>
        </header>
        <section class="content"><app-container></app-container></section>
      </main>
    `;
  }
}

View.register("app-root", AppRoot);
