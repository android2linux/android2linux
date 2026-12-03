/**
 * @file Mobile data's words in Settings › Network: why it is down, which access point it uses, and
 * the check on an access point the person types (design/GUIDELINES.md, plain words).
 */
/** @import { MobileApn, MobileData } from "../../../contract.ts" */

/** The bearer's IP versions, as the access point's sheet offers them. */
export const IP_TYPES = Object.freeze(/** @type {const} */ ([
  ["", "Automatic"],
  ["ipv4v6", "Both"],
  ["ipv4", "IPv4"],
  ["ipv6", "IPv6"],
]));

/**
 * The Mobile data row's caption: what is wrong in a few words, else the carrier.
 * @param {MobileData} mobile
 * @returns {string}
 */
export const mobileCaption = (mobile) => {
  switch (mobile.problem) {
    case "no-sim": return "No SIM";
    case "sim-locked": return "SIM locked";
    case "no-apn": return "Needs an access point";
    case "choose-apn": return "Choose an access point";
    case "throttled": return "Waiting to retry";
    case "failed": return "Not connected";
    default: return mobile.carrier.name.length > 0 ? mobile.carrier.name : mobile.on ? "On" : "Off";
  }
};

/**
 * What to do about a problem, as a sentence; "" when there is none.
 * @param {MobileData} mobile
 * @returns {string}
 */
export const mobileAdvice = (mobile) => {
  const carrier = mobile.carrier.name.length > 0 ? mobile.carrier.name : "your carrier";
  switch (mobile.problem) {
    case "no-sim": return "Put a SIM in to use mobile data.";
    case "sim-locked": return "Unlock the SIM with its PIN to use mobile data.";
    case "no-apn": return `carlOS does not know ${carrier}'s access point. Type the one ${carrier} gives for data (it is on their website or in their texts).`;
    case "choose-apn": return `Several carriers share ${carrier}'s network. Choose yours in Access point.`;
    case "throttled": return "The modem is waiting a few minutes after failed attempts before it tries again.";
    case "failed": return "Mobile data could not connect. Check the access point, or turn it off and on.";
    default: return "";
  }
};

/**
 * The Access point row's value: automatic or the person's, and the APN in use.
 * @param {MobileApn} apn
 * @returns {string}
 */
export const apnSummary = (apn) => {
  const name = apn.name.length > 0 ? apn.name : "none";
  return apn.mode === "auto" ? "Automatic · " + name : name;
};

/**
 * What is wrong with a typed access point; "" when it can be saved.
 * @param {{ apn: string, username: string }} form
 * @returns {string}
 */
export const apnFormError = (form) => {
  const apn = form.apn.trim();
  if (apn.length === 0) return "Type the access point's name.";
  if (/\s/.test(apn)) return "An access point's name has no spaces.";
  if (apn.length > 100) return "That name is too long for an access point.";
  if (/\s/.test(form.username.trim())) return "A username has no spaces.";
  return "";
};
