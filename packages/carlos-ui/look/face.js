/**
 * @file The look's faces: the font file a theme brings, and Selawik, the look's own face.
 */

/**
 * The @font-face rule for a theme's font file, or "" when the theme uses the look's own face.
 * The file is on the package's origin (/.carlos/fonts/) on carlOS, and in the page's assets in a tab.
 * @param {string} font a CSS family stack, its first family the face's name
 * @param {string} fontUrl
 * @returns {string}
 */
export const fontFace = (font, fontUrl) => {
  if (fontUrl.length === 0) return "";
  const family = font.split(",")[0].trim().replace(/^["']|["']$/g, "");
  if (family.length === 0) return "";
  const file = fontUrl.slice(fontUrl.lastIndexOf("/") + 1);
  return "@font-face { font-family: \"" + family + "\"; src: url(\"" + fontUrl + "\"), url(\"/assets/fonts/" + file + "\"); font-weight: 100 900; }";
};

/**
 * Selawik, the look's own face, from the shell's files: on the package's origin on carlOS
 * (/.carlos/fonts/) and in the page's assets in a tab (/assets/fonts/).
 */
export const SELAWIK = [
  [300, "selawkl.ttf"],
  [350, "selawksl.ttf"],
  [400, "selawk.ttf"],
  [600, "selawksb.ttf"],
].map(([weight, file]) => "@font-face { font-family: Selawik; font-weight: " + String(weight) + "; src: url(\"/.carlos/fonts/" + String(file) + "\"), url(\"/assets/fonts/" + String(file) + "\"); }").join("\n");
