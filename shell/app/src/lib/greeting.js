/** @file The greeting the boot and the person's tile say: "Hello" on the very first run, then the hour's, to the person's first name. */

/**
 * The greeting for a local hour, 0 to 23.
 * @param {number} hour
 * @returns {string}
 */
export const greetingForHour = (hour) => {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 18) return "Good afternoon";
  return "Good evening";
};

/**
 * "Hello" on the first run, the hour's greeting on every later one.
 * @param {number} hour
 * @param {boolean} firstRun
 * @returns {string}
 */
export const greetingFor = (hour, firstRun) => (firstRun ? "Hello" : greetingForHour(hour));

/**
 * The name a greeting uses: the first word of the person's name ("Jane" of "Jane Doe").
 * @param {string} name
 * @returns {string}
 */
export const firstName = (name) => name.trim().split(/\s+/)[0] ?? "";
