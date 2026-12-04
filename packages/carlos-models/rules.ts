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

/** A phone number's digits, for comparing two spellings of it. */
export const digitsOf = (number: string): string => number.replace(/[^0-9]/g, "");

/** Whether two spellings are the same number: the same digits, or the same last eight of eight or more. */
export const sameNumber = (left: string, right: string): boolean => {
  const a = digitsOf(left);
  const b = digitsOf(right);
  if (a.length === 0 || b.length === 0) return left.trim() === right.trim();
  if (a === b) return true;
  return a.length >= 8 && b.length >= 8 && a.slice(-8) === b.slice(-8);
};

/** A contact's numbers as kept: each `{ number, kind }` trimmed, a kind it does not know read as "other", and a number twice kept once. */
export const contactNumbers = (value: unknown): { number: string; kind: string }[] => {
  const numbers: { number: string; kind: string }[] = [];
  if (!Array.isArray(value)) return numbers;
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const entry = item as Record<string, unknown>;
    const number = typeof entry["number"] === "string" ? entry["number"].trim() : "";
    if (number.length === 0 || numbers.some((kept) => sameNumber(kept.number, number))) continue;
    const kind = entry["kind"];
    numbers.push({ number, kind: kind === "mobile" || kind === "home" || kind === "work" ? kind : "other" });
  }
  return numbers;
};
