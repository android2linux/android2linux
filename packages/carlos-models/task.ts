import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";
import type { Row } from "@lightstart/light/model/types.ts";
import { clipped, createdOf } from "./rules.ts";
import { dueOf, timeValue } from "./tasks-rules.ts";

const task = defineModel("task", {
  $store: "device",
  $hooks: {
    /** A task's title is trimmed to 200 characters, its day and time are real ones or none; it is made now unless it says when. */
    beforeAdd: (data: Row): Row => ({ ...data, title: clipped(data["title"], 200), due: dueOf(data["due"]), time: timeValue(data["time"]), created: createdOf(data) }),
    /** Done now, or undone: `doneAt` follows `done` unless the change sets it itself. */
    beforeEdit: (data: Row): Row => {
      const next: Row = { ...data };
      if ("title" in next) next["title"] = clipped(next["title"], 200);
      if ("due" in next) next["due"] = dueOf(next["due"]);
      if ("time" in next) next["time"] = timeValue(next["time"]);
      if (typeof next["done"] === "boolean" && !("doneAt" in next)) next["doneAt"] = next["done"] === true ? Date.now() : null;
      return next;
    },
  },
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
