import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";

const contact = defineModel("contact", {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  numbers: T.array({ defaultValue: [] }),
  favorite: T.boolean({ defaultValue: false }),
});

/** A person in Phone's contacts, kept by the backend (shell/src/contacts.ts). @typedef {import("@lightstart/light/model").ModelRow<typeof contact>} ContactRow */

export default contact;
