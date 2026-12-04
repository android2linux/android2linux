import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";

const duty = defineModel("duty", {
  $store: "device",
  title: T.string({ required: true }),
  days: T.array({ defaultValue: [0, 1, 2, 3, 4, 5, 6] }),
  time: T.string({ defaultValue: null, nullable: true }),
  doneOn: T.string({ defaultValue: null, nullable: true }),
  streak: T.number({ defaultValue: 0 }),
  created: T.number({ defaultValue: 0 }),
});

/** Something done daily or on some weekdays, kept by the backend. */
export type Duty = ModelRow<typeof duty>;

export default duty;
