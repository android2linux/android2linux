import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";

class Clock extends Controller {
  now = signal(new Date());

  constructor() {
    super("clock");
  }

  connected() {
    /** @type {ReturnType<typeof setInterval> | null} */
    let every = null;
    const tick = () => {
      this.now.value = new Date();
    };
    const first = setTimeout(() => {
      tick();
      every = setInterval(tick, 60000);
    }, (60 - new Date().getSeconds()) * 1000);
    this.$own(() => {
      clearTimeout(first);
      if (every !== null) clearInterval(every);
    });
    return null;
  }
}

export default new Clock();
