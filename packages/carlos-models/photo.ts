import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";

const photo = defineModel("photo", {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  takenAt: T.number({ defaultValue: 0 }),
  width: T.number({ defaultValue: 0 }),
  height: T.number({ defaultValue: 0 }),
  camera: T.string({ defaultValue: "" }),
  bytes: T.number({ defaultValue: 0 }),
});

/** A picture in Pictures, by its file name (its id); removing one deletes the file. */
export type PhotoRow = ModelRow<typeof photo>;

export default photo;
