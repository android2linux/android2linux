/** @file Phone's command bar: Edit and Delete on a person's page, New person and Import in people. */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/** @import { Contact } from "../../../contract.ts" */

/** @typedef {{ id: string, icon: string, short: string, long: string }} CommandItem */

class PhoneCommands extends View.props({
  view: T.string({ defaultValue: "recents" }),
  person: /** @type {import("@lightstart/light/types").TypeDefinition<Contact | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  /** @returns {CommandItem[]} */
  _items() {
    if (this.view === "person" && this.person !== null)
      return [
        { id: "edit", icon: "os-settings", short: "edit", long: "Edit" },
        { id: "delete", icon: "os-trash", short: "delete", long: "Delete" },
      ];

    if (this.view === "people")
      return [
        { id: "new-person", icon: "os-plus", short: "new person", long: "New person" },
        { id: "import", icon: "os-download", short: "import contacts", long: "Import contacts" },
      ];

    return [];
  }

  render() {
    const items = this._items();
    return html`
      <carlos-command-bar .items=${items} @command=${(/** @type {CustomEvent<{ id: string }>} */ event) => this.$emit("carlos-phone-commands", event.detail)} ?hidden=${items.length === 0}></carlos-command-bar>
    `;
  }
}

View.register("carlos-phone-commands", PhoneCommands);
