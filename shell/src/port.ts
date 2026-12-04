/**
 * @file The backend's end of the page's rpc channel, over the desktop bridge: what the backend posts
 * reaches the page as `window.__desktopPort(frame)`, and what the page posts with
 * `window.__desktopPortSend(frame)` arrives through the bridge's binding as a `$port` call (which
 * takes no reply). `@lightstart/rpc` reads it as any `Port`; `serveModels` serves the models on it.
 */

type Listener = (event: { data: unknown }) => void;

export class BridgePort {
  private listeners: Listener[] = [];
  private readonly send: (data: unknown) => void;

  /** @param send how a frame reaches the page (it drops frames while the page is not there) */
  constructor(send: (data: unknown) => void) {
    this.send = send;
  }

  postMessage(data: unknown): void {
    this.send(data);
  }

  addEventListener(name: string, listener: Listener): void {
    if (name === "message") this.listeners.push(listener);
  }

  removeEventListener(name: string, listener: Listener): void {
    if (name === "message") this.listeners = this.listeners.filter((entry) => entry !== listener);
  }

  /** A frame the page posted. */
  deliver(data: unknown): void {
    for (const listener of this.listeners.slice()) listener({ data });
  }
}

/** The page's side, installed with the bridge at document start: `__desktopPortSend` and the listeners `__desktopPort` calls. */
export const portShim = `(() => {
  if (typeof window.__desktopPortSend === "function") return;
  const send = window.__desktopSend;
  if (typeof send !== "function") return;
  const listeners = [];
  window.__desktopPortSend = (frame) => send(JSON.stringify([0, "$port", [frame]]));
  window.__desktopPortListen = (listener) => {
    listeners.push(listener);
    return () => {
      const at = listeners.indexOf(listener);
      if (at >= 0) listeners.splice(at, 1);
    };
  };
  window.__desktopPort = (frame) => {
    for (const listener of listeners.slice()) listener(frame);
  };
})();`;
