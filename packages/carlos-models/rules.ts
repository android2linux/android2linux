/**
 * @file What the models' hooks share: text trimmed to a length, a row's creation time, and the
 * colours a new project takes in turn.
 */
import type { Row } from "@lightstart/light/model/types.ts";

/** The colours a project with none takes, in turn. */
export const PROJECT_COLORS = ["#4f46e5", "#0f766e", "#c2410c", "#475569", "#be185d", "#0369a1", "#4d7c0f", "#7c3aed"];

/** `value` as text, trimmed and cut to `limit` characters. */
export const clipped = (value: unknown, limit: number): string => (typeof value === "string" ? value.trim().slice(0, limit) : "");

/** A row's creation time: the one it carries (an import keeps it), else now. */
export const createdOf = (row: Row): number => {
  const created = row["created"];
  return typeof created === "number" && created > 0 ? created : Date.now();
};
