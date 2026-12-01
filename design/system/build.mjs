// Builds the design system canvas, and writes the tokens' CSS: design/system/tokens.css (the
// canvases) and shell/app/src/styles/tokens.css (the shell).
import { writeFileSync } from "node:fs";
import { css } from "./tokens.mjs";
import { layoutCanvas } from "@lightstart/design";
import directions from "./directions.mjs";

const tokensCss = css("night");
writeFileSync("tokens.css", tokensCss);
writeFileSync("tokens-day.css", css("day"));
writeFileSync("../../shell/app/src/styles/tokens.css", css("night"));
const n = layoutCanvas(".", directions(tokensCss));
console.log(`${n} boards; tokens.css, tokens-day.css and shell/app/src/styles/tokens.css written`);
