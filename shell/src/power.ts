/**
 * @file The battery, as the kernel reports it under /sys/class/power_supply: the level, and whether
 * it charges when the kernel can tell (a phone without a charger driver reports "Unknown").
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Battery } from "../contract.ts";
import { defineService, method, type Service } from "../host/service.ts";

const read = (path: string): string => {
  try {
    return readFileSync(path, "utf8").trim();
  } catch {
    return "";
  }
};

/** @param root the power_supply folder (a test passes its own) */
export const battery = (root: string): Battery => {
  let names: string[] = [];
  try {
    names = readdirSync(root);
  } catch {
    names = [];
  }
  for (const name of names) {
    const base = join(root, name);
    if (read(join(base, "type")) !== "Battery") continue;
    const level = Number(read(join(base, "capacity")));
    if (!Number.isFinite(level)) continue;
    const status = read(join(base, "status"));
    const charging = status === "Charging" || status === "Full" ? "yes" : status === "Discharging" || status === "Not charging" ? "no" : "unknown";
    return { present: true, level: Math.max(0, Math.min(100, Math.round(level))), charging };
  }
  return { present: false, level: 0, charging: "unknown" };
};

export const powerService = (root: string): Service =>
  defineService({
    name: "power",
    methods: [method("battery", [], () => battery(root))],
    events: [],
  });
