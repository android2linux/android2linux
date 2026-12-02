import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import clock from "../controllers/clock.js";
import lock from "../controllers/lock.js";
import { lockDate } from "../lib/lock.js";
import { clockText } from "../lib/time.js";

class LockFallback extends View {
  render() {
    const now = clock.now.value;
    return html`
      <div class="lock-fallback">
        <div class="lock-fallback-time">${clockText(now)}</div>
        <div class="lock-fallback-date">${lockDate(now)}</div>
        <button type="button" class="lock-fallback-unlock" @click=${() => void lock.go()}>Unlock</button>
      </div>
    `;
  }
}

View.register("carlos-lock-fallback", LockFallback);
