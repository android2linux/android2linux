/**
 * @file Files' command bars: New folder, Rename, Delete, Search, Sort and Select on the desktop and
 * the phone, and what the selection carries on the phone.
 */
import View from "@lightstart/light";
import T from "@lightstart/light/types";
import { html } from "@lightstart/light/html";

/** @import { Entry } from "../../../contract.ts" */

/** @typedef {{ id: string, icon: string, short: string, long: string, primary?: boolean, disabled?: boolean }} CommandItem */
/** @typedef {{ id: string }} CommandsEvent */

class FilesCommands extends View.props({
  compact: T.boolean({ defaultValue: false }),
  variant: T.string({ defaultValue: "desktop" }),
  selectMode: T.boolean({ defaultValue: false }),
  selection: /** @type {import("@lightstart/light/types").TypeDefinition<Entry[]>} */ (T.array({ defaultValue: [] })),
  selected: /** @type {import("@lightstart/light/types").TypeDefinition<Entry | null>} */ (T.object({ attribute: false, defaultValue: null })),
}) {
  /** @returns {CommandItem[]} */
  _desktop() {
    const selected = this.selected;
    return [
      { id: "new-folder", icon: "os-plus", short: "new folder", long: "New folder", primary: true },
      { id: "rename-selected", icon: "os-notes", short: "rename", long: "Rename", disabled: selected === null },
      { id: "delete-selected", icon: "os-x", short: "delete", long: "Delete", disabled: selected === null },
    ];
  }

  /** @returns {CommandItem[]} */
  _compact() {
    if (this.selectMode) {
      const selection = this.selection;
      const target = selection.length === 1 ? selection[0] : undefined;
      const items = selection.length > 0
        ? [{ id: "delete-selection", icon: "os-x", short: "delete", long: "Delete" }]
        : [];
      if (target !== undefined) items.push({ id: "rename-target", icon: "os-notes", short: "rename", long: "Rename" });
      if (target !== undefined && target.kind === "folder") items.push({ id: "open-target", icon: "os-right", short: "open", long: "Open" });
      items.push({ id: "cancel-selection", icon: "os-x", short: "cancel", long: "Cancel" });
      return items;
    }
    if (this.selected === null)
      return [
        { id: "new-folder", icon: "os-plus", short: "new folder", long: "New folder" },
        { id: "search", icon: "os-search", short: "search", long: "Search" },
        { id: "sort", icon: "os-list", short: "sort", long: "Sort" },
        { id: "select", icon: "os-gridview", short: "select", long: "Select" },
      ];

    return [
      { id: "open-selected", icon: "os-right", short: "open", long: "Open" },
      { id: "rename-selected", icon: "os-notes", short: "rename", long: "Rename" },
      { id: "delete-selected", icon: "os-x", short: "delete", long: "Delete" },
    ];
  }

  render() {
    if (this.variant === "compact") {
      const notice = this.selectMode ? this.selection.length + " selected" : "";
      return html`<carlos-command-bar ?hidden=${!this.compact} notice=${notice} .items=${this._compact()} @command=${(/** @type {CustomEvent<CommandsEvent>} */ event) => this.$emit("carlos-files-commands", event.detail)}></carlos-command-bar>`;
    }
    return html`<carlos-command-bar ?hidden=${this.compact} .items=${this._desktop()} @command=${(/** @type {CustomEvent<CommandsEvent>} */ event) => this.$emit("carlos-files-commands", event.detail)}></carlos-command-bar>`;
  }
}

View.register("carlos-files-commands", FilesCommands);
