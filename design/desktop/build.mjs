// Builds the desktop canvas from directions.mjs with the design system's tokens.
import { css } from "../system/tokens.mjs";
import { layoutCanvas } from "@lightstart/design";
import directions from "./directions.mjs";

console.log(`${layoutCanvas(".", directions(css("night")))} boards`);
