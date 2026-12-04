import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A text conversation, by the other side's number (its id); read only. */
export type ConversationRow = Row & {
  id: string;
  number: string;
  last: string;
  at: number;
  unread: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  number: T.string({ defaultValue: "" }),
  last: T.string({ defaultValue: "" }),
  at: T.number({ defaultValue: 0 }),
  unread: T.number({ defaultValue: 0 }),
};

const conversation = defineModel<ConversationRow>("conversation", schema);

export default conversation;
