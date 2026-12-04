import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";
import type { Row } from "@lightstart/light/model/types.ts";
import { contactNumbers } from "./rules.ts";

const contact = defineModel("contact", {
  $store: "device",
  $hooks: {
    /** A contact's name is trimmed and its numbers kept once each. */
    beforeAdd: (data: Row): Row => ({ ...data, name: typeof data["name"] === "string" ? data["name"].trim() : "", numbers: contactNumbers(data["numbers"]) }),
    beforeEdit: (data: Row): Row => {
      const next: Row = { ...data };
      if ("name" in next) next["name"] = typeof next["name"] === "string" ? next["name"].trim() : "";
      if ("numbers" in next) next["numbers"] = contactNumbers(next["numbers"]);
      return next;
    },
  },
  name: T.string({ defaultValue: "" }),
  numbers: T.array({ defaultValue: [] }),
  favorite: T.boolean({ defaultValue: false }),
});

/** A person in Phone's contacts, kept by the backend (shell/src/contacts.ts). */
export type ContactRow = ModelRow<typeof contact>;

export default contact;
