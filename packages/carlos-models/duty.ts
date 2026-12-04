import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";
import type { Row } from "@lightstart/light/model/types.ts";
import { ALL_DAYS, clipped, createdOf, daysOf, without } from "./rules.ts";
import { timeValue } from "./tasks-rules.ts";

const duty = defineModel("duty", {
  $store: "device",
  $hooks: {
    /** A duty's title is trimmed to 200 characters, its days are weekdays (every one unless it says), its time a real one or none; it is made now unless it says when. */
    beforeAdd: (data: Row): Row => ({ ...data, title: clipped(data["title"], 200), days: daysOf(data["days"], ALL_DAYS), time: timeValue(data["time"]), created: createdOf(data) }),
    /** A change keeps the same rules; days that are not a list leave the duty's as they are. */
    beforeEdit: (data: Row): Row => {
      const next: Row = "days" in data && !Array.isArray(data["days"]) ? without(data, "days") : { ...data };
      if ("title" in next) next["title"] = clipped(next["title"], 200);
      if ("days" in next) next["days"] = daysOf(next["days"], ALL_DAYS);
      if ("time" in next) next["time"] = timeValue(next["time"]);
      return next;
    },
  },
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
