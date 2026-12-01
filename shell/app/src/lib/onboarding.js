/**
 * @file The first-use steps as data and small decisions: how many steps there are, the words each
 * one shows, the colours the tasks backend gives a project without one, and the checks that keep a
 * project chip from being added twice or past three. Pure, so the controller and the view agree.
 */

export const STEP_COUNT = 5;

export const PROJECT_COLORS = Object.freeze(["#4f46e5", "#0f766e", "#c2410c", "#475569", "#be185d", "#0369a1", "#4d7c0f", "#7c3aed"]);

export const SUGGESTIONS = Object.freeze(["A trip", "Moving house", "Learning something", "A project at work", "Taxes", "Training for a race"]);

export const HINTS = Object.freeze(["Swipe left for all your apps", "Pull down from the top for quick settings", "Search or ask from here"]);

/**
 * The label of the one button in the foot of a step.
 * @param {number} step
 * @returns {string}
 */
export const primaryLabel = (step) => (step === 0 || step === STEP_COUNT - 1 ? "Start" : "Continue");

/**
 * The first letter of a name, capitalised; "" when there is no name.
 * @param {string} name
 * @returns {string}
 */
export const initialOf = (name) => {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : "";
};

/**
 * The first word of a name, for the Ready step's greeting; "" when there is no name.
 * @param {string} name
 * @returns {string}
 */
export const firstNameOf = (name) => {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return trimmed.split(/\s+/)[0] ?? "";
};

/**
 * Whether `name` may join the chosen projects: not empty, not already there, and fewer than three.
 * @param {string} name
 * @param {ReadonlyArray<string>} projects
 * @returns {boolean}
 */
export const canAddProject = (name, projects) => {
  const clean = typeof name === "string" ? name.trim() : "";
  return clean.length > 0 && projects.length < 3 && !projects.includes(clean);
};

/**
 * The colour for the project at `index`, from the same palette the tasks backend uses.
 * @param {number} index
 * @returns {string}
 */
export const projectColor = (index) => PROJECT_COLORS[((Math.floor(index) % PROJECT_COLORS.length) + PROJECT_COLORS.length) % PROJECT_COLORS.length] ?? PROJECT_COLORS[0] ?? "#4f46e5";

/**
 * Whether the steps run on this visit: never after `setup=skip`, always when asked, and otherwise on
 * the first run only.
 * @param {{ setup?: string, onboarding?: boolean, onboarded?: boolean }} options
 * @returns {boolean}
 */
export const shouldStart = (options) => {
  if (options.setup === "skip") return false;
  if (options.onboarding === true) return true;
  return options.onboarded === false;
};
