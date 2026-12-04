/**
 * @file The automation hooks other programs drive carlOS through over the DevTools protocol:
 * `window.__browser` for the phone's benchmark and the screenshot tools, `window.__shell` for the
 * shell's apps and state, and `window.__settings` for Settings' pages. It publishes them when the
 * controllers connect and removes them when it stops.
 */
import { Controller } from "@lightstart/light/controller/class";
import apps from "./apps.js";
import browser from "./browser.js";
import desktop from "./desktop.js";
import keyboard from "./keyboard.js";
import lock from "./lock.js";
import notifications from "./notifications.js";
import power from "./power.js";
import quick from "./quick.js";
import search from "./search.js";
import settings from "./settings.js";
import switcher from "./switcher.js";
import system from "./system.js";
import screenshot from "./screenshot.js";
import volumeHud from "./volume-hud.js";
import weather from "./weather.js";
import windows from "./windows.js";

/** @import { SiteNotificationEvent } from "../../../contract.ts" */

/**
 * @typedef {{ temp?: number, icon?: string, place?: string, code?: number } | null} WeatherInput
 * @typedef {{ id: string, minimized: boolean, maximized: boolean, focused: boolean }} WindowState
 * @typedef {{
 *   openTab: (url: string) => unknown,
 *   openSite: (url: string) => unknown,
 *   navigate: (url: string) => void,
 *   active: () => Element | null,
 *   count: () => number,
 *   blocked: () => number,
 * }} BrowserHooks
 * @typedef {{
 *   open: (app: string) => boolean,
 *   toggleStart: () => void,
 *   search: () => void,
 *   setWeather: (value: WeatherInput) => void,
 *   home: () => void,
 *   size: () => "compact" | "medium" | "expanded",
 *   windows: () => WindowState[],
 *   minimize: (app: string) => void,
 *   focus: (app: string) => void,
 *   switcher: () => void,
 *   keyboard: () => void,
 *   quick: () => void,
 *   notify: (options: Parameters<typeof notifications.notify>[0]) => string,
 *   clearNotifications: () => void,
 *   siteNotification: (value: SiteNotificationEvent) => void,
 *   siteTitle: (url: string, title: string) => void,
 *   back: () => void,
 *   lock: () => void,
 *   askPin: () => void,
 *   unlock: () => void,
 *   power: () => void,
 *   volumeKey: (level: number) => void,
 *   screenshot: (path: string) => void,
 * }} ShellHooks
 * @typedef {{ show: (page?: string) => void, page: () => string }} SettingsHooks
 * @typedef {typeof window & { __browser?: BrowserHooks, __shell?: ShellHooks, __settings?: SettingsHooks }} AutomatedWindow
 */

class Automation extends Controller {
  constructor() {
    super("automation");
  }

  connected() {
    const hooks = /** @type {AutomatedWindow} */ (window);
    hooks.__browser = {
      openTab: (url) => browser.openTab(url),
      openSite: (url) => browser.openSite(url),
      navigate: (url) => browser.navigate(url),
      active: () => {
        const tab = browser.activeTab();
        return tab === null ? null : document.querySelector('[data-tab="' + tab.id + '"]');
      },
      count: () => browser.tabCount.value,
      blocked: () => browser.blockedCount.value,
    };
    hooks.__shell = {
      open: (app) => {
        if (apps.byId(app) === null) return windows.open(app);
        void apps.open(app);
        return true;
      },
      toggleStart: () => desktop.toggle(),
      search: () => search.open(),
      setWeather: (value) => {
        weather.current.value = value === null ? null : {
          temp: typeof value.temp === "number" ? value.temp : 0,
          icon: typeof value.icon === "string" ? value.icon : "cloud",
          place: typeof value.place === "string" ? value.place : "",
          code: typeof value.code === "number" ? value.code : 0,
        };
      },
      home: () => windows.home(),
      size: () => system.size.value,
      windows: () => windows.list.value.map((win) => ({
        id: win.id,
        minimized: win.minimized,
        maximized: win.maximized,
        focused: win.id === windows.focused.value,
      })),
      minimize: (app) => windows.minimize(app),
      focus: (app) => windows.focus(app),
      switcher: () => switcher.open(),
      keyboard: () => keyboard.toggle(),
      quick: () => quick.toggle(),
      notify: (options) => notifications.notify(options),
      clearNotifications: () => notifications.clear(),
      siteNotification: (value) => browser.siteNotification(value),
      siteTitle: (url, title) => browser.siteTitle(url, title),
      back: () => windows.back(),
      lock: () => lock.lock(),
      askPin: () => lock.askPin(),
      unlock: () => lock.unlock(),
      power: () => power.press(),
      volumeKey: (level) => volumeHud.show({ present: true, level, muted: level === 0 }),
      screenshot: (path) => screenshot.taken(path),
    };
    hooks.__settings = {
      show: (page) => {
        windows.open("settings");
        const name = page;
        if (typeof name === "string") requestAnimationFrame(() => settings.setPage(name));
      },
      page: () => settings.page.value,
    };
    this.$own(() => {
      delete hooks.__browser;
      delete hooks.__shell;
      delete hooks.__settings;
    });
    return null;
  }
}

export default new Automation();
