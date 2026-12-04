import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A task in Tasks, kept by the backend (shell/src/tasks.ts). */
export type Task = Row & {
  id: string;
  title: string;
  project: string | null;
  due: string | null;
  time: string | null;
  today: boolean;
  done: boolean;
  doneAt: number | null;
  created: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  title: T.string({ required: true }),
  project: T.string({ defaultValue: null, nullable: true }),
  due: T.string({ defaultValue: null, nullable: true }),
  time: T.string({ defaultValue: null, nullable: true }),
  today: T.boolean({ defaultValue: false }),
  done: T.boolean({ defaultValue: false }),
  doneAt: T.number({ defaultValue: null, nullable: true }),
  created: T.number({ defaultValue: 0 }),
};

const task = defineModel<Task>("task", schema);

export default task;
