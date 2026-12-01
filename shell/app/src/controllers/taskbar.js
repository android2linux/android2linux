/**
 * @file The desktop taskbar's search field: it filters Start, opens it, and sends typed addresses
 * on to the browser.
 */

import { Controller } from "@lightstart/light/controller/class";
import desktop from "./desktop.js";
import start from "./start.js";

class Taskbar extends Controller {
  constructor() {
    super("taskbar");
  }

  /** @param {string} value */
  setFilter(value) {
    desktop.setFilter(value);
    if (value.trim().length > 0) desktop.open();
  }

  /** @param {string} value */
  submit(value) {
    const text = value.trim();
    if (text.length === 0) return;
    desktop.close();
    desktop.setFilter("");
    void start.openUrl(text);
  }

  escape() {
    desktop.close();
  }
}

export default new Taskbar();
