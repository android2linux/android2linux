import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** A track of the Music folder, with its album's id; read only. */
export type TrackRow = Row & {
  id: string;
  album: string;
  title: string;
  artist: string;
  track: number;
  duration: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  album: T.string({ defaultValue: "" }),
  title: T.string({ defaultValue: "" }),
  artist: T.string({ defaultValue: "" }),
  track: T.number({ defaultValue: 0 }),
  duration: T.number({ defaultValue: 0 }),
};

const track = defineModel<TrackRow>("track", schema);

export default track;
