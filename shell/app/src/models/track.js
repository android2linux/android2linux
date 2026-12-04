import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";

const track = defineModel("track", {
  $store: "device",
  album: T.string({ defaultValue: "" }),
  title: T.string({ defaultValue: "" }),
  artist: T.string({ defaultValue: "" }),
  track: T.number({ defaultValue: 0 }),
  duration: T.number({ defaultValue: 0 }),
});

/** A track of the Music folder, with its album's id; read only. @typedef {import("@lightstart/light/model").ModelRow<typeof track>} TrackRow */

export default track;
