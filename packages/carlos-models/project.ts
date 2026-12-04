import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";

const project = defineModel("project", {
  $store: "device",
  name: T.string({ required: true }),
  color: T.string({ defaultValue: "" }),
  lock: T.string({ defaultValue: "titles" }),
  created: T.number({ defaultValue: 0 }),
});

/** A project in Tasks, kept by the backend. */
export type Project = ModelRow<typeof project>;

export default project;
