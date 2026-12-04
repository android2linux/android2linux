// The backend's store on Light: carlOS's task schema in JSON Lines files through Light's jsonl adapter.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";
import type { ModelSchema } from "@lightstart/light/model";
import { openJsonl } from "@lightstart/light/model/jsonl";

const schema: ModelSchema = {
  title: T.string({ required: true }),
  done: T.boolean({ defaultValue: false }),
};
const task = defineModel("task", schema);

const io = {
  read: (path: string): string | null => (existsSync(path) ? readFileSync(path, "utf8") : null),
  append: (path: string, text: string): void => { appendFileSync(path, text); },
  write: (path: string, text: string): void => { writeFileSync(path + ".tmp", text); renameSync(path + ".tmp", path); },
};

const main = async () => {
  mkdirSync("/tmp/spike-jsonl", { recursive: true });
  await openJsonl({ name: "carlos", dir: "/tmp/spike-jsonl", io, models: [task] });
  const added = await task.add({ title: "Book the flat" });
  await task.edit(added.id, { done: true });
  const rows = await task.getAll({});
  console.log("rows", rows.length, JSON.stringify(rows[rows.length - 1]));
};
main().then(() => process.exit(0), (error) => { console.log("error", String(error)); process.exit(1); });
