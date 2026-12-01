/**
 * @file The person controller.
 *
 * - `load`: the person at the phone, from the backend: their name and their picture, if there is one.
 */
import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";

class Person extends Controller {
  name = signal("");
  /** @type {import("@lightstart/light/signals").Signal<string | null>} */
  picture = signal(/** @type {string | null} */ (null));

  constructor() {
    super("person");
  }

  connected() {
    return this.load();
  }

  async load() {
    try {
      const me = await backend().call.me();
      this.name.value = typeof me.name === "string" ? me.name : "";
      this.picture.value = typeof me.picture === "string" && me.picture.length > 0 ? me.picture : null;
    } catch {
      this.name.value = "";
    }
  }

  /**
   * Keeps the name and the picture chosen during setup; the picture is a data URL or null.
   * @param {string} name
   * @param {string | null} picture
   */
  async save(name, picture) {
    const me = await backend().call.setMe({ name, picture });
    this.name.value = me.name;
    this.picture.value = me.picture ?? null;
  }
}

export default new Person();
