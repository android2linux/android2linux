/**
 * @file Notes' colours as a Light theme object (`defineApp({ theme })`): its dark ground and
 * surfaces, its text, the amber of its bar and focus, the red of Delete. The stylesheet reads them
 * under Light's names.
 */
export default {
  name: "notes",
  canvas: { background: "#14161c" },
  text: { color: "#f2f3f5", muted: "#a5abb8" },
  color: { primary: "#f0a30a", surface: "#1c1f27", raised: "#262a34", danger: "#ff8a8a" },
  border: { color: "#2b303b", width: "1px" },
};
