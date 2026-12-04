import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";

const task = defineModel("task", {
  $store: "device",
  title: T.string({ required: true }),
  project: T.string({ defaultValue: null, nullable: true }),
  due: T.string({ defaultValue: null, nullable: true }),
  time: T.string({ defaultValue: null, nullable: true }),
  today: T.boolean({ defaultValue: false }),
  done: T.boolean({ defaultValue: false }),
  doneAt: T.number({ defaultValue: null, nullable: true }),
  created: T.number({ defaultValue: 0 }),
});

/** A task in Tasks, kept by the backend (shell/src/tasks.ts). */
export type Task = ModelRow<typeof task>;

export default task;
