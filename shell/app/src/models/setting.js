import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";

const setting = defineModel("setting", {
  theme: T.string({ defaultValue: "solid" }),
  background: T.string({ defaultValue: "dunes-mist" }),
  font: T.string({ defaultValue: "selawik" }),
  onboarded: T.boolean({ defaultValue: false }),
  booted: T.boolean({ defaultValue: false }),
  quiet: T.boolean({ defaultValue: false }),
});

/** The phone's own choices, one row kept on the device. @typedef {import("@lightstart/light/model").ModelRow<typeof setting>} Setting */

export default setting;
