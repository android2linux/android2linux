/**
 * @file The battery, as the kernel reports it under /sys/class/power_supply: the level, and whether
 * it charges. When the battery cannot tell (a phone without a charger driver reports "Unknown"),
 * a charger that is online (a USB or mains supply) counts as charging, and none online as not.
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

/** Whether a supply other than a battery is online: "unknown" when none says. @param root @param names */
const plugged = (root: string, names: string[]): Battery["charging"] => {
  let seen = false;
  for (const name of names) {
    const base = join(root, name);
    if (read(join(base, "type")) === "Battery") continue;
    const online = read(join(base, "online"));
    if (online === "1") return "yes";
    if (online === "0") seen = true;
  }
  return seen ? "no" : "unknown";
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
    const charging = status === "Charging" || status === "Full" ? "yes" : status === "Discharging" || status === "Not charging" ? "no" : plugged(root, names);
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
