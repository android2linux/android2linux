import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";

const album = defineModel("album", {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  artist: T.string({ defaultValue: "" }),
  year: T.number({ defaultValue: 0 }),
  /** One of the system's own sounds' albums, listed after the person's. */
  system: T.boolean({ defaultValue: false }),
});

/** An album of the Music folder, made from its tracks' tags; read only. */
export type AlbumRow = ModelRow<typeof album>;

export default album;
