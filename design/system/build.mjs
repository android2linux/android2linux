// Builds the design system canvas, and writes the tokens: design/system/tokens.css (the canvases,
// Night), shell/app/src/styles/tokens.css (the shell's first paint, in the default theme) and
// shell/app/src/lib/themes.js (every theme as data, which the shell applies at run time).
import { writeFileSync } from "node:fs";
import { css, defaultTheme, themesModule } from "./tokens.mjs";
import { layoutCanvas } from "@lightstart/design";
import directions from "./directions.mjs";

const tokensCss = css("night");
writeFileSync("tokens.css", tokensCss);
writeFileSync("tokens-day.css", css("day"));
writeFileSync("../../shell/app/src/styles/tokens.css", css(defaultTheme));
writeFileSync("../../shell/app/src/lib/themes.js", themesModule());
const n = layoutCanvas(".", directions(tokensCss));
console.log(`${n} boards; tokens.css, tokens-day.css, shell/app/src/styles/tokens.css and shell/app/src/lib/themes.js written`);
