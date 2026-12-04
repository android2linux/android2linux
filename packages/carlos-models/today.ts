import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";

const today = defineModel("today", {
  $store: "device",
  kind: T.string({ required: true }),
  item: T.string({ required: true }),
  title: T.string({ defaultValue: "" }),
  time: T.string({ defaultValue: null, nullable: true }),
  done: T.boolean({ defaultValue: false }),
  project: T.string({ defaultValue: null, nullable: true }),
});

/** A row of Today as the backend orders it (a duty due today, or a task due today or overdue): read only, its id `<kind>:<item>`. */
export type TodayRow = ModelRow<typeof today>;

export default today;
