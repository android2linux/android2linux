import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** An album of the Music folder, made from its tracks' tags; read only. */
export type AlbumRow = Row & {
  id: string;
  name: string;
  artist: string;
  year: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  artist: T.string({ defaultValue: "" }),
  year: T.number({ defaultValue: 0 }),
};

const album = defineModel<AlbumRow>("album", schema);

export default album;
