import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A person in Phone's contacts, kept by the backend (shell/src/contacts.ts). */
export type ContactRow = Row & {
  id: string;
  name: string;
  numbers: { number: string; kind: string }[];
  favorite: boolean;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  numbers: T.array({ defaultValue: [] }),
  favorite: T.boolean({ defaultValue: false }),
};

const contact = defineModel<ContactRow>("contact", schema);

export default contact;
