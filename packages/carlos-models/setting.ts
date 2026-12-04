import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** The phone's own choices, one row kept on the device. */
export type Setting = Row & {
  id: string;
  theme: string;
  layout: string;
  tiles: string;
  background: string;
  font: string;
  lockLook: string;
  lockFont: string;
  lockMessages: string;
  lockTask: string;
  lockWeather: boolean;
  lockMusic: boolean;
  homeLook: string;
  homeOptions: Record<string, unknown>;
  onboarded: boolean;
  booted: boolean;
  quiet: boolean;
  devMenu: boolean;
  stayAwake: boolean;
  textSize: string;
  navButtons: string;
  callsSeenAt: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  theme: T.string({ defaultValue: "" }),
  layout: T.string({ defaultValue: "" }),
  tiles: T.string({ defaultValue: "solid" }),
  background: T.string({ defaultValue: "dunes-mist" }),
  font: T.string({ defaultValue: "selawik" }),
  lockLook: T.string({ defaultValue: "" }),
  lockFont: T.string({ defaultValue: "" }),
  lockMessages: T.string({ defaultValue: "count" }),
  lockTask: T.string({ defaultValue: "title" }),
  lockWeather: T.boolean({ defaultValue: true }),
  lockMusic: T.boolean({ defaultValue: true }),
  homeLook: T.string({ defaultValue: "" }),
  homeOptions: T.object({ defaultValue: {} }),
  onboarded: T.boolean({ defaultValue: false }),
  booted: T.boolean({ defaultValue: false }),
  quiet: T.boolean({ defaultValue: false }),
  devMenu: T.boolean({ defaultValue: false }),
  stayAwake: T.boolean({ defaultValue: false }),
  textSize: T.string({ defaultValue: "default" }),
  navButtons: T.string({ defaultValue: "spread" }),
  callsSeenAt: T.number({ defaultValue: 0 }),
};

const setting = defineModel<Setting>("setting", schema);

export default setting;
