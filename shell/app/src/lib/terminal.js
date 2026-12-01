/**
 * @file The Terminal's text: a theme token with a fallback, and the line the pty's end prints.
 */

/**
 * A token from the theme, or a fallback before it has loaded.
 * @param {{ getPropertyValue: (name: string) => string }} styles
 * @param {string} name
 * @param {string} fallback
 * @returns {string}
 */
export const tokenOf = (styles, name, fallback) => {
  const value = styles.getPropertyValue(name).trim();
  return value.length > 0 ? value : fallback;
};

/**
 * What xterm writes when the shell exits.
 * @param {number} status
 * @returns {string}
 */
export const exitText = (status) => "\r\n[process exited with status " + String(status) + "]\r\n";
