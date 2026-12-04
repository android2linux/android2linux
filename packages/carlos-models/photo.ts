import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A picture in Pictures, by its file name (its id); removing one deletes the file. */
export type PhotoRow = Row & {
  id: string;
  name: string;
  takenAt: number;
  width: number;
  height: number;
  camera: string;
  bytes: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  takenAt: T.number({ defaultValue: 0 }),
  width: T.number({ defaultValue: 0 }),
  height: T.number({ defaultValue: 0 }),
  camera: T.string({ defaultValue: "" }),
  bytes: T.number({ defaultValue: 0 }),
};

const photo = defineModel<PhotoRow>("photo", schema);

export default photo;
