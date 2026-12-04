import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A row of Today as the backend orders it (a duty due today, or a task due today or overdue): read only, its id `<kind>:<item>`. */
export type TodayRow = Row & {
  id: string;
  kind: string;
  item: string;
  title: string;
  time: string | null;
  done: boolean;
  project: string | null;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  kind: T.string({ required: true }),
  item: T.string({ required: true }),
  title: T.string({ defaultValue: "" }),
  time: T.string({ defaultValue: null, nullable: true }),
  done: T.boolean({ defaultValue: false }),
  project: T.string({ defaultValue: null, nullable: true }),
};

const today = defineModel<TodayRow>("today", schema);

export default today;
