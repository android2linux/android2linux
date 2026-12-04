/**
 * @file The stores a browser test opens: the app's own in memory, and the device store over the
 * backend (the demo bridge in the test page), so the backend's collections are there as on a phone.
 */
import { MemoryAdapterType } from "@lightstart/app/stores.ts";
import { DeviceAdapterType } from "../../src/lib/backend/adapter.js";

/** @returns {import("@lightstart/app/stores.ts").AdapterType[]} */
export const deviceStores = () => [new MemoryAdapterType(), new DeviceAdapterType()];
