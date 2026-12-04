/**
 * @file What the status bar shows of the system's readings (contract.ts `Battery`, `Modem`,
 * `Network`): each part that is missing or failed is null, and hides.
 */

/** @import { Battery, Modem, Network } from "../../../contract.ts" */

/**
 * The battery as the status bar draws it, or null without one.
 * @param {Battery | undefined} info
 * @returns {{ level: number, charging: boolean, low: boolean } | null}
 */
export const batteryShown = (info) => {
  if (info === undefined || info.present !== true) return null;
  const charging = info.charging === "yes";
  return { level: info.level, charging, low: info.level <= 15 && !charging };
};

/**
 * The cell signal in four bars, the technology and whether data is up, or null without a modem.
 * @param {Modem | undefined} info
 * @returns {{ bars: number, tech: string, data: boolean } | null}
 */
export const cellShown = (info) => {
  if (info === undefined || info.present !== true) return null;
  const level = Number.isFinite(info.signal) ? Math.max(0, Math.min(100, Math.round(info.signal))) : 0;
  return { bars: level < 25 ? 1 : level < 50 ? 2 : level < 75 ? 3 : 4, tech: typeof info.tech === "string" ? info.tech : "", data: info.data === true };
};

/**
 * Whether a wireless link is up.
 * @param {Network | undefined} network
 * @returns {boolean}
 */
export const wifiUp = (network) => {
  const links = network !== undefined && Array.isArray(network.interfaces) ? network.interfaces : [];
  return links.some((link) => link.kind === "wireless" && ["routable", "carrier", "up"].includes(link.state));
};
