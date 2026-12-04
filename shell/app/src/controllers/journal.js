/**
 * @file The journal: lines the shell's views write to the backend's log (the page's own console is
 * not visible on the phone). A line that cannot be written is dropped.
 */
import { Controller } from "@lightstart/light/controller/class";
import { backend } from "../lib/backend/index.js";

class Journal extends Controller {
  constructor() {
    super("journal");
  }

  /**
   * @param {string} level "info", "warn" or "error"
   * @param {string} text
   */
  write(level, text) {
    void Promise.resolve(backend().log(level, text)).catch(() => {});
  }
}

export default new Journal();
