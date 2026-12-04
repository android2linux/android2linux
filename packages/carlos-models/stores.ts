/**
 * @file The stores carlOS's models keep their rows in, declared once for the backend that opens
 * them and the page that reaches them: `main` (the person's choices), `device` (what the phone
 * keeps: tasks, contacts, calls, messages, installed apps, the media's index) and `session`
 * (memory, gone with the run). A store names no adapter type, so each host keeps it its own way:
 * the backend in JSON Lines files, the demo's worker in the tab.
 */
import type { StoreConfig } from "@lightstart/app";

export const stores: Record<string, StoreConfig> = {
  main: {},
  session: { adapter: "memory" },
  device: {},
};
