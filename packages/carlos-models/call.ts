import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A call in the log, newest first as the backend keeps it; read only. */
export type CallRow = Row & {
  id: string;
  number: string;
  name: string;
  direction: string;
  missed: boolean;
  at: number;
  seconds: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  number: T.string({ defaultValue: "" }),
  name: T.string({ defaultValue: "" }),
  direction: T.string({ defaultValue: "out" }),
  missed: T.boolean({ defaultValue: false }),
  at: T.number({ defaultValue: 0 }),
  seconds: T.number({ defaultValue: 0 }),
};

const call = defineModel<CallRow>("call", schema);

export default call;
