import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";

const album = defineModel("album", {
  $store: "device",
  name: T.string({ defaultValue: "" }),
  artist: T.string({ defaultValue: "" }),
  year: T.number({ defaultValue: 0 }),
});

/** An album of the Music folder, made from its tracks' tags; read only. @typedef {import("@lightstart/light/model").ModelRow<typeof album>} AlbumRow */

export default album;
