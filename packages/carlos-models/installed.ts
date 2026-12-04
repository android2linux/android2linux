import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema, Row } from "@lightstart/light/model";

/** An installed app: its record (shell/contract.ts `App`, every field kept) and what it was allowed. Adding one installs it, editing it changes what it may do, removing it uninstalls it. */
export type InstalledRow = Row & {
  id: string;
  kind: string;
  name: string;
  granted: string[];
  start: boolean;
  notifications: boolean;
  addedAt: number;
  updatedAt: number;
};

/** The schema, typed `ModelSchema` so scriptc compiles it (the backend keeps these rows). */
export const schema: ModelSchema = {
  $store: "device",
  kind: T.string({ defaultValue: "site" }),
  name: T.string({ defaultValue: "" }),
  granted: T.array({ defaultValue: [] }),
  start: T.boolean({ defaultValue: false }),
  notifications: T.boolean({ defaultValue: false }),
  addedAt: T.number({ defaultValue: 0 }),
  updatedAt: T.number({ defaultValue: 0 }),
};

const installed = defineModel<InstalledRow>("installed", schema);

export default installed;
