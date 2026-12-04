import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A project in Tasks, kept by the backend. */
export type Project = Row & {
  id: string;
  name: string;
  color: string;
  lock: string;
  created: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  name: T.string({ required: true }),
  color: T.string({ defaultValue: "" }),
  lock: T.string({ defaultValue: "titles" }),
  created: T.number({ defaultValue: 0 }),
};

const project = defineModel<Project>("project", schema);

export default project;
