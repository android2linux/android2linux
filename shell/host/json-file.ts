import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseJson } from "./check.ts";

export const readJson = (path: string): unknown => {
  try {
    return parseJson(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
};

export const writeJson = (path: string, value: unknown, mode?: number): void => {
  const folder = dirname(path);
  mkdirSync(folder, { recursive: true });
  const temp = path + ".tmp-" + String(process.pid) + "-" + String(Date.now()) + "-" + Math.random().toString(36).slice(2, 8);
  const text = JSON.stringify(value) ?? "null";
  try {
    if (mode === undefined) writeFileSync(temp, text);
    else writeFileSync(temp, text, { mode });
    renameSync(temp, path);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch {
      // The temporary file may never have been made.
    }
    throw error;
  }
};
