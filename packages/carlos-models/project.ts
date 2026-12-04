import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelRow } from "@lightstart/light/model";
import type { HookContext, Row } from "@lightstart/light/model/types.ts";
import { PROJECT_COLORS, clipped, createdOf } from "./rules.ts";

const project = defineModel("project", {
  $store: "device",
  $hooks: {
    /** A project's name is trimmed to 60 characters; with no colour it takes the next of the palette. */
    beforeAdd: async (data: Row, ctx: HookContext): Promise<Row> => {
      const given = typeof data["color"] === "string" && /^#[0-9a-f]{6}$/i.test(data["color"]) ? data["color"].toLowerCase() : "";
      const color = given.length > 0 ? given : PROJECT_COLORS[(await ctx.store.count("project")) % PROJECT_COLORS.length] ?? PROJECT_COLORS[0];
      return { ...data, name: clipped(data["name"], 60), color, created: createdOf(data) };
    },
    /** A removed project's tasks stay, with no project. */
    afterRemove: async (_row: Row, ctx: HookContext): Promise<void> => {
      const page = await ctx.store.query("task", { where: { project: String(ctx.id) } });
      for (const task of page.rows) await ctx.store.edit("task", String(task["id"]), { project: null });
    },
  },
  name: T.string({ required: true }),
  color: T.string({ defaultValue: "" }),
  lock: T.string({ defaultValue: "titles" }),
  created: T.number({ defaultValue: 0 }),
});

/** A project in Tasks, kept by the backend. */
export type Project = ModelRow<typeof project>;

export default project;
