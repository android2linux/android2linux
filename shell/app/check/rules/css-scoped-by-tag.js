/**
 * @file carlos-os/css-scoped-by-tag: every top-level rule of the shell's stylesheets is scoped
 * through a view's tag, as Light's components scope theirs (`:where(tag) …`). The document's own
 * elements (`:root`, `html`, `body`) and `@font-face`/`@keyframes` blocks are allowed; rules inside
 * `@media`, `@supports`, `@layer` and `@container` are checked as top-level ones. A vendored
 * stylesheet (one whose header carries an `@license`) is left alone.
 */
import { defineRule } from "@lightstart/light/check";
import { stripCssComments } from "@lightstart/light/check/strip-comments.js";

const SCOPED = /^(?::where\(\s*)?(?:carlos-[\w-]+|lc-[\w-]+|app-[\w-]+|:root|html|body)(?![\w-])/;
const GROUPING = /^@(?:media|supports|layer|container)\b/;

/**
 * Splits a selector list on its top-level commas.
 * @param {string} list
 * @returns {string[]}
 */
const selectorsOf = (list) => {
  /** @type {string[]} */
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  out.push(list.slice(start));
  return out.map((s) => s.trim()).filter((s) => s.length > 0);
};

/**
 * The offsets and texts of the rules a stylesheet scopes itself with: its top-level rules, and
 * those directly inside a grouping at-rule.
 * @param {string} css
 * @returns {{ offset: number, prelude: string }[]}
 */
export const topLevelRules = (css) => {
  /** @type {{ offset: number, prelude: string }[]} */
  const rules = [];
  /** @type {("group" | "rule" | "skip")[]} */
  const stack = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === ";" && (stack.length === 0 || stack[stack.length - 1] === "group")) start = i + 1;
    else if (c === "{") {
      const raw = css.slice(start, i);
      const prelude = raw.trim();
      const offset = start + raw.length - raw.trimStart().length;
      const inside = stack.length === 0 || stack[stack.length - 1] === "group";
      if (!inside) stack.push("skip");
      else if (GROUPING.test(prelude)) stack.push("group");
      else if (prelude.startsWith("@")) stack.push("skip");
      else {
        rules.push({ offset, prelude });
        stack.push("rule");
      }
      start = i + 1;
    } else if (c === "}") {
      stack.pop();
      start = i + 1;
    }
  }
  return rules;
};

export default defineRule({
  severity: "error",
  description: "Every top-level selector in the shell's stylesheets is scoped through a view's tag",
  why: "the stylesheets load into one document, so an unscoped class reaches every element that happens to share its name; scoping through the tag (`:where(carlos-thing) …`), as Light's components do, keeps each rule to the view it belongs to",
  check(ctx) {
    for (const file of ctx.files()) {
      if (!file.startsWith("src/") || !file.endsWith(".css")) continue;
      const raw = ctx.read(file) || "";
      if (/^\s*\/\*[\s\S]*?@license[\s\S]*?\*\//.test(raw)) continue;
      const css = stripCssComments(raw);
      for (const { offset, prelude } of topLevelRules(css))
        for (const selector of selectorsOf(prelude)) {
          if (SCOPED.test(selector)) continue;
          ctx.report({ file, offset: offset + Math.max(0, prelude.indexOf(selector)), message: `"${selector.slice(0, 60)}" is not scoped: start it with its view's tag, :where(carlos-…) …` });
        }

    }
  },
});
