import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** Something done daily or on some weekdays, kept by the backend. */
export type Duty = Row & {
  id: string;
  title: string;
  days: number[];
  time: string | null;
  doneOn: string | null;
  streak: number;
  created: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  title: T.string({ required: true }),
  days: T.array({ defaultValue: [0, 1, 2, 3, 4, 5, 6] }),
  time: T.string({ defaultValue: null, nullable: true }),
  doneOn: T.string({ defaultValue: null, nullable: true }),
  streak: T.number({ defaultValue: 0 }),
  created: T.number({ defaultValue: 0 }),
};

const duty = defineModel<Duty>("duty", schema);

export default duty;
