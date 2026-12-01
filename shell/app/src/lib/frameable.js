/**
 * @file The sites a page may show inside an iframe, written by scripts/frameable.mjs from their
 * headers (no X-Frame-Options, no frame-ancestors). Do not edit: run the script again.
 */

/** Hosts that allow being framed. */
export const FRAMEABLE_HOSTS = Object.freeze(["chat.deepseek.com","en.wikipedia.org","example.com","lobste.rs"]);
