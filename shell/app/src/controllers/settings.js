import { Controller } from "@lightstart/light/controller/class";
import { signal } from "@lightstart/light/signals";
import { backend } from "../lib/backend/index.js";
import system from "./system.js";
import windows from "./windows.js";
import { PAGES, clampLevel, formatUptime, messageOf, pinError } from "../lib/settings.js";
import { apnFormError } from "../lib/mobile.js";
/** @import { About, Brightness, Display, GpuInfo, MobileApnEntry, MobileCarrier, MobileData, Network, Privacy, ScreenSettings, SecurityState, Updates, Volume, WifiNetworks } from "../../../contract.ts" */
/** @import { Choices } from "../lib/settings.js" */

/**
 * @typedef {{ kind: "pin" | "recovery" | "powerwash", current: string, pin: string, repeat: string, error: string, setting?: boolean }} SecurityForm
 * @typedef {{ ssid: string, password: string, show: boolean, busy: boolean, error: string }} Join
 * @typedef {{ apn: string, username: string, password: string, ipType: "" | "ipv4" | "ipv6" | "ipv4v6" }} ApnForm
 * @typedef {{ carrier: MobileCarrier, entries: MobileApnEntry[], loading: boolean, form: ApnForm | null, busy: boolean, error: string }} ApnSheet
 * @typedef {{ title: string, options: ReadonlyArray<readonly [number | string, string]>, current: number | string, pick: (value: number | string) => Promise<void> | void }} Choice
 * @typedef {"volume" | "brightness"} LevelKind
 */

class Settings extends Controller {
  /** @type {import("@lightstart/light/signals").Signal<string>} */
  page = signal("about");
  listView = signal(false);

  /** @type {import("@lightstart/light/signals").Signal<Network | null>} */
  network = signal(/** @type {Network | null} */ (null));
  networkError = signal("");

  /** @type {import("@lightstart/light/signals").Signal<WifiNetworks | null>} */
  wifi = signal(/** @type {WifiNetworks | null} */ (null));
  wifiError = signal("");
  wifiBusy = signal(false);
  wifiStatus = signal("");

  /** @type {import("@lightstart/light/signals").Signal<MobileData | null>} */
  mobile = signal(/** @type {MobileData | null} */ (null));
  mobileError = signal("");
  mobileBusy = signal(false);

  /** @type {import("@lightstart/light/signals").Signal<Display | null>} */
  display = signal(/** @type {Display | null} */ (null));
  displayError = signal("");
  /** @type {import("@lightstart/light/signals").Signal<Set<string>>} */
  displayBusy = signal(/** @type {Set<string>} */ (new Set()));
  /** @type {import("@lightstart/light/signals").Signal<Map<string, string>>} */
  displayErrors = signal(/** @type {Map<string, string>} */ (new Map()));

  /** @type {import("@lightstart/light/signals").Signal<Brightness | null>} */
  brightness = signal(/** @type {Brightness | null} */ (null));
  brightnessError = signal("");
  /** @type {import("@lightstart/light/signals").Signal<ScreenSettings | null>} */
  screen = signal(/** @type {ScreenSettings | null} */ (null));
  screenError = signal("");
  screenBusy = signal(false);

  /** @type {import("@lightstart/light/signals").Signal<Volume | null>} */
  sound = signal(/** @type {Volume | null} */ (null));
  soundError = signal("");
  soundBusy = signal(false);

  /** @type {import("@lightstart/light/signals").Signal<Privacy | null>} */
  privacy = signal(/** @type {Privacy | null} */ (null));
  privacyError = signal("");
  privacyBusy = signal(false);

  /** @type {import("@lightstart/light/signals").Signal<Updates | null>} */
  updates = signal(/** @type {Updates | null} */ (null));
  updatesError = signal("");
  updatesBusy = signal(false);
  updatesConfirm = signal(false);

  /** @type {import("@lightstart/light/signals").Signal<About | null>} */
  about = signal(/** @type {About | null} */ (null));
  aboutError = signal("");
  /** @type {import("@lightstart/light/signals").Signal<GpuInfo | null>} */
  gpu = signal(/** @type {GpuInfo | null} */ (null));
  uptimeText = signal("");

  /** @type {import("@lightstart/light/signals").Signal<SecurityState | null>} */
  security = signal(/** @type {SecurityState | null} */ (null));
  securityError = signal("");
  /** @type {import("@lightstart/light/signals").Signal<SecurityForm | null>} */
  securityForm = signal(/** @type {SecurityForm | null} */ (null));
  recoveryKey = signal("");

  /** @type {import("@lightstart/light/signals").Signal<Join | null>} */
  join = signal(/** @type {Join | null} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<Choice | null>} */
  choice = signal(/** @type {Choice | null} */ (null));
  /** @type {import("@lightstart/light/signals").Signal<ApnSheet | null>} */
  apnSheet = signal(/** @type {ApnSheet | null} */ (null));

  uptime = 0;
  uptimeAt = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  uptimeTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  wifiTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  updatesTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  securityTimer = null;

  wantKey = false;
  volumePending = /** @type {number | null} */ (null);
  /** @type {ReturnType<typeof setTimeout> | null} */
  volumeTimer = null;
  volumeLastSent = 0;
  brightnessPending = /** @type {number | null} */ (null);
  /** @type {ReturnType<typeof setTimeout> | null} */
  brightnessTimer = null;
  brightnessLastSent = 0;

  constructor() {
    super("settings");
  }

  connected() {
    this.$own(windows.onBack("settings", () => this.back()));
    if (typeof document === "undefined") return null;
    const onKey = (/** @type {KeyboardEvent} */ event) => {
      if (event.key !== "Escape" || windows.front.value !== "settings") return;
      if (this.dismiss()) event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    this.$own(() => document.removeEventListener("keydown", onKey));
    return null;
  }

  open() {
    this.page.value = "about";
    this.listView.value = system.size.value === "compact";
    this.updatesConfirm.value = false;
    this.securityForm.value = null;
    this.join.value = null;
    this.apnSheet.value = null;
    this.choice.value = null;
    this.stopTimers();
    void this.ensureDevices();
    if (this.listView.value) this.prefetchSummaries();
    else void this.load("about");
  }

  stop() {
    this.stopTimers();
  }

  stopTimers() {
    for (const timer of [this.uptimeTimer, this.wifiTimer, this.updatesTimer, this.securityTimer, this.volumeTimer, this.brightnessTimer])
      if (timer !== null) clearTimeout(timer);

    this.uptimeTimer = null;
    this.wifiTimer = null;
    this.updatesTimer = null;
    this.securityTimer = null;
    this.volumeTimer = null;
    this.brightnessTimer = null;
    this.volumePending = null;
    this.brightnessPending = null;
  }

  back() {
    if (this.apnSheet.value !== null) {
      this.closeApn();
      return true;
    }
    if (this.join.value !== null) {
      this.closeJoin();
      return true;
    }
    if (this.choice.value !== null) {
      this.closeChoice();
      return true;
    }
    if (system.size.value !== "compact" || this.listView.value) return false;
    this.showList();
    return true;
  }

  dismiss() {
    if (this.apnSheet.value !== null) {
      this.closeApn();
      return true;
    }
    if (this.join.value !== null) {
      this.closeJoin();
      return true;
    }
    if (this.choice.value !== null) {
      this.closeChoice();
      return true;
    }
    if (system.size.value !== "compact" || this.listView.value) return false;
    this.showList();
    return true;
  }

  /** @param {string} name */
  setPage(name) {
    if (!PAGES.some((entry) => entry.id === name)) return;
    if (name === "sound" && this.sound.value !== null && this.sound.value.present !== true) return;
    this.stopTimers();
    this.join.value = null;
    this.apnSheet.value = null;
    this.choice.value = null;
    this.page.value = name;
    this.listView.value = false;
    this.updatesConfirm.value = false;
    this.securityForm.value = null;
    void this.load(name);
  }

  showList() {
    if (system.size.value !== "compact") {
      void this.load(this.page.value);
      return;
    }
    this.stopTimers();
    this.join.value = null;
    this.apnSheet.value = null;
    this.choice.value = null;
    this.listView.value = true;
    this.updatesConfirm.value = false;
    this.securityForm.value = null;
    this.prefetchSummaries();
  }

  async ensureDevices() {
    const tasks = [];
    if (this.sound.value === null)
      tasks.push((async () => {
        try {
          this.sound.value = await backend().call.volume();
          this.soundError.value = "";
        } catch (error) {
          this.soundError.value = messageOf(error);
        }
      })());

    if (this.brightness.value === null)
      tasks.push((async () => {
        try {
          this.brightness.value = await backend().call.brightness();
          this.brightnessError.value = "";
        } catch (error) {
          this.brightnessError.value = messageOf(error);
        }
      })());

    await Promise.all(tasks);
  }

  prefetchSummaries() {
    void this.ensureDevices();
    for (const entry of PAGES) void this.prefetchSummary(entry.id);
  }

  /** @param {string} name */
  async prefetchSummary(name) {
    try {
      if (name === "network" && this.network.value === null) this.network.value = await backend().call.network();
      else if (name === "display" && this.display.value === null) this.display.value = await backend().call.display();
      else if (name === "sound" && this.sound.value === null) this.sound.value = await backend().call.volume();
      else if (name === "privacy" && this.privacy.value === null) this.privacy.value = await backend().call.privacy();
      else if (name === "updates" && this.updates.value === null) this.updates.value = await backend().call.updates();
      else if (name === "security") await this.loadSecurity();
      else if (name === "about" && this.about.value === null) this.about.value = await backend().call.about();
    } catch {
      return;
    }
    if (name === "display" && this.brightness.value === null)
      try {
        this.brightness.value = await backend().call.brightness();
      } catch {
        this.brightness.value = null;
      }

  }

  /** @param {string} name */
  async load(name) {
    if (name === "network") await this.loadNetwork();
    else if (name === "display") await this.loadDisplay();
    else if (name === "sound") await this.loadSound();
    else if (name === "privacy") await this.loadPrivacy();
    else if (name === "security") await this.loadSecurity();
    else if (name === "updates") await this.loadUpdates();
    else await this.loadAbout();
  }

  async loadNetwork() {
    this.networkError.value = "";
    this.wifiError.value = "";
    this.mobileError.value = "";
    this.wifiStatus.value = "";
    this.join.value = null;
    this.apnSheet.value = null;
    await Promise.all([
      (async () => {
        try {
          const answer = await backend().call.network();
          if (this.page.value === "network") this.network.value = answer;
        } catch (error) {
          if (this.page.value === "network") this.networkError.value = messageOf(error);
        }
      })(),
      (async () => {
        try {
          const answer = await backend().call.wifiNetworks();
          if (this.page.value === "network") this.wifi.value = answer;
        } catch (error) {
          if (this.page.value === "network") this.wifiError.value = messageOf(error);
        }
      })(),
      (async () => {
        try {
          const answer = await backend().call.mobileData();
          if (this.page.value === "network") this.mobile.value = answer;
        } catch (error) {
          if (this.page.value === "network") this.mobileError.value = messageOf(error);
        }
      })(),
    ]);
    if (this.page.value !== "network") return;
    this.scheduleWifiPoll();
  }

  stopWifiPoll() {
    if (this.wifiTimer !== null) {
      clearTimeout(this.wifiTimer);
      this.wifiTimer = null;
    }
  }

  scheduleWifiPoll() {
    if (this.wifiTimer !== null) return;
    if (this.page.value !== "network") return;
    this.wifiTimer = setTimeout(async () => {
      this.wifiTimer = null;
      if (this.page.value !== "network") return;
      if (this.join.value !== null) {
        this.scheduleWifiPoll();
        return;
      }
      await this.refreshWifi();
      this.scheduleWifiPoll();
    }, 10000);
  }

  async refreshWifi() {
    try {
      const answer = await backend().call.wifiNetworks();
      if (this.page.value === "network") {
        this.wifi.value = answer;
        this.wifiError.value = "";
      }
    } catch (error) {
      if (this.page.value === "network") this.wifiError.value = messageOf(error);
    }
    try {
      const answer = await backend().call.mobileData();
      if (this.page.value === "network") {
        this.mobile.value = answer;
        this.mobileError.value = "";
      }
    } catch (error) {
      if (this.page.value === "network") this.mobileError.value = messageOf(error);
    }
  }

  async changeWifiRadio() {
    const wifi = this.wifi.value;
    if (wifi === null || this.wifiBusy.value) return;
    this.wifiBusy.value = true;
    this.wifiError.value = "";
    this.wifiStatus.value = "";
    try {
      await backend().call.setWifi(wifi.on !== true);
      await this.refreshWifi();
    } catch (error) {
      this.wifiError.value = messageOf(error);
    } finally {
      this.wifiBusy.value = false;
    }
  }

  /** @param {import("../../../contract.ts").WifiNetwork} entry */
  chooseWifi(entry) {
    if (this.wifiBusy.value || entry.active) return;
    if (entry.secure && entry.known !== true) this.openJoin(entry.ssid);
    else void this.joinNetwork(entry.ssid);
  }

  /** @param {string} ssid */
  async joinNetwork(ssid) {
    if (this.wifiBusy.value) return;
    this.wifiBusy.value = true;
    this.wifiStatus.value = "Connecting…";
    this.wifiError.value = "";
    try {
      const answer = await backend().call.joinWifi(ssid, "");
      if (answer.ok) {
        this.wifiStatus.value = "Connected";
        await this.refreshWifi();
      } else {
        this.wifiStatus.value = "";
        this.wifiError.value = answer.error;
      }
    } catch (error) {
      this.wifiStatus.value = "";
      this.wifiError.value = messageOf(error);
    } finally {
      this.wifiBusy.value = false;
    }
  }

  /** @param {string} ssid */
  openJoin(ssid) {
    this.join.value = { ssid, password: "", show: false, busy: false, error: "" };
  }

  closeJoin() {
    const join = this.join.value;
    if (join !== null && join.busy) return;
    this.join.value = null;
  }

  /** @param {string} password */
  setJoinPassword(password) {
    const join = this.join.value;
    if (join !== null) this.join.value = { ...join, password };
  }

  toggleJoinShow() {
    const join = this.join.value;
    if (join !== null) this.join.value = { ...join, show: !join.show };
  }

  async submitJoin() {
    const join = this.join.value;
    if (join === null || join.busy) return;
    this.join.value = { ...join, busy: true, error: "" };
    try {
      const answer = await backend().call.joinWifi(join.ssid, join.password);
      if (answer.ok) {
        this.join.value = null;
        this.wifiStatus.value = "Connected";
        await this.refreshWifi();
      } else
        this.join.value = { ...join, busy: false, error: answer.error };

    } catch (error) {
      this.join.value = { ...join, busy: false, error: messageOf(error) };
    }
  }

  /** Opens the access point's sheet with the carrier's access points from the provider database. @returns {Promise<void>} */
  async openApn() {
    const mobile = this.mobile.value;
    if (mobile === null) return;
    this.apnSheet.value = { carrier: mobile.carrier, entries: [], loading: true, form: null, busy: false, error: "" };
    try {
      const answer = await backend().call.mobileApns();
      const sheet = this.apnSheet.value;
      if (sheet !== null) this.apnSheet.value = { ...sheet, carrier: answer.carrier, entries: answer.entries, loading: false };
    } catch (error) {
      const sheet = this.apnSheet.value;
      if (sheet !== null) this.apnSheet.value = { ...sheet, loading: false, error: messageOf(error) };
    }
  }

  closeApn() {
    const sheet = this.apnSheet.value;
    if (sheet !== null && sheet.busy) return;
    this.apnSheet.value = null;
  }

  /** Types an access point of one's own, starting from the one in use when it is the person's. @returns {void} */
  openApnForm() {
    const sheet = this.apnSheet.value;
    const apn = this.mobile.value?.apn;
    if (sheet === null) return;
    const own = apn !== undefined && apn.mode === "manual";
    this.apnSheet.value = { ...sheet, error: "", form: { apn: own ? apn.name : "", username: own ? apn.username : "", password: "", ipType: own ? apn.ipType : "" } };
  }

  /**
   * @param {keyof ApnForm} field
   * @param {string} value
   */
  setApnField(field, value) {
    const sheet = this.apnSheet.value;
    if (sheet === null || sheet.form === null) return;
    const form = field === "ipType" ? { ...sheet.form, ipType: /** @type {ApnForm["ipType"]} */ (value) } : { ...sheet.form, [field]: value };
    this.apnSheet.value = { ...sheet, form, error: "" };
  }

  /**
   * Saves a choice: carlOS's automatic one, an access point from the list, or the typed one.
   * @param {"auto" | MobileApnEntry | "form"} pick
   */
  async chooseApn(pick) {
    const sheet = this.apnSheet.value;
    if (sheet === null || sheet.busy) return;
    /** @type {import("../../../contract.ts").MobileApnChoice} */
    let choice = { mode: "auto" };
    if (pick === "form") {
      const form = sheet.form;
      if (form === null) return;
      const problem = apnFormError(form);
      if (problem.length > 0) {
        this.apnSheet.value = { ...sheet, error: problem };
        return;
      }
      choice = { mode: "manual", apn: form.apn.trim(), username: form.username.trim(), password: form.password, ipType: form.ipType };
    } else if (pick !== "auto")
      choice = { mode: "manual", apn: pick.apn, username: pick.username, password: pick.password, ipType: "" };
    this.apnSheet.value = { ...sheet, busy: true, error: "" };
    try {
      this.mobile.value = await backend().call.setMobileApn(choice);
      this.apnSheet.value = null;
    } catch (error) {
      this.apnSheet.value = { ...sheet, busy: false, error: messageOf(error) };
    }
  }

  async changeMobile() {
    const mobile = this.mobile.value;
    if (mobile === null || this.mobileBusy.value) return;
    this.mobileBusy.value = true;
    this.mobileError.value = "";
    try {
      this.mobile.value = await backend().call.setMobileData(mobile.on !== true);
    } catch (error) {
      this.mobileError.value = messageOf(error);
    } finally {
      this.mobileBusy.value = false;
    }
  }

  async loadDisplay() {
    this.displayError.value = "";
    this.brightnessError.value = "";
    this.screenError.value = "";
    await Promise.all([
      (async () => {
        try {
          this.display.value = await backend().call.display();
        } catch (error) {
          if (this.page.value === "display") this.displayError.value = messageOf(error);
        }
      })(),
      (async () => {
        try {
          this.brightness.value = await backend().call.brightness();
        } catch (error) {
          if (this.page.value === "display") this.brightnessError.value = messageOf(error);
        }
      })(),
      (async () => {
        if (system.size.value !== "compact") return;
        try {
          this.screen.value = await backend().call.screenSettings();
        } catch (error) {
          if (this.page.value === "display") this.screenError.value = messageOf(error);
        }
      })(),
    ]);
  }

  async loadSound() {
    this.soundError.value = "";
    try {
      this.sound.value = await backend().call.volume();
    } catch (error) {
      this.soundError.value = messageOf(error);
    }
  }

  async loadPrivacy() {
    this.privacyError.value = "";
    try {
      this.privacy.value = await backend().call.privacy();
    } catch (error) {
      this.privacyError.value = messageOf(error);
    }
  }

  async loadUpdates() {
    this.updatesError.value = "";
    try {
      this.updates.value = await backend().call.updates();
    } catch (error) {
      this.updatesError.value = messageOf(error);
    }
    this.scheduleUpdatesPoll();
  }

  async loadAbout() {
    this.aboutError.value = "";
    this.uptimeText.value = formatUptime(this.liveUptime());
    this.startUptime();
    try {
      this.about.value = await backend().call.about();
      this.noteUptime(this.about.value.uptime);
      this.uptimeText.value = formatUptime(this.liveUptime());
    } catch (error) {
      if (this.page.value === "about") this.aboutError.value = messageOf(error);
    }
    try {
      this.gpu.value = await backend().call.gpuInfo();
    } catch {
      this.gpu.value = null;
    }
  }

  /** @param {number} value */
  noteUptime(value) {
    if (typeof value !== "number" || value <= 0) return;
    this.uptime = value;
    this.uptimeAt = Date.now();
  }

  liveUptime() {
    return this.uptime > 0 ? this.uptime + (Date.now() - this.uptimeAt) / 1000 : 0;
  }

  startUptime() {
    if (this.uptimeTimer !== null) return;
    this.uptimeTimer = setTimeout(() => {
      this.uptimeTimer = null;
      if (this.page.value !== "about" || this.listView.value) return;
      this.uptimeText.value = formatUptime(this.liveUptime());
      this.startUptime();
    }, 1000);
  }

  /** @param {LevelKind} kind @param {number} level */
  previewLevel(kind, level) {
    if (kind === "volume") {
      const sound = this.sound.value;
      if (sound === null) return;
      this.sound.value = { ...sound, level: clampLevel(level, 0) };
      this.queueLevel("volume", this.sound.value.level);
    } else {
      const brightness = this.brightness.value;
      if (brightness === null) return;
      this.brightness.value = { ...brightness, level: clampLevel(level, 1) };
      this.queueLevel("brightness", this.brightness.value.level);
    }
  }

  /** @param {LevelKind} kind @param {number} level */
  queueLevel(kind, level) {
    const timer = kind === "volume" ? this.volumeTimer : this.brightnessTimer;
    const lastSent = kind === "volume" ? this.volumeLastSent : this.brightnessLastSent;
    if (kind === "volume") this.volumePending = level;
    else this.brightnessPending = level;
    if (timer !== null) return;
    const delay = Math.max(0, 100 - (Date.now() - lastSent));
    const run = () => {
      if (kind === "volume") {
        this.volumeTimer = null;
        const pending = this.volumePending;
        this.volumePending = null;
        if (pending !== null) {
          this.volumeLastSent = Date.now();
          void this.changeVolume(pending);
        }
      } else {
        this.brightnessTimer = null;
        const pending = this.brightnessPending;
        this.brightnessPending = null;
        if (pending !== null) {
          this.brightnessLastSent = Date.now();
          void this.changeBrightness(pending);
        }
      }
    };
    if (kind === "volume") this.volumeTimer = setTimeout(run, delay);
    else this.brightnessTimer = setTimeout(run, delay);
  }

  /** @param {LevelKind} kind @param {number} level */
  commitLevel(kind, level) {
    if (kind === "volume") {
      if (this.volumeTimer !== null) clearTimeout(this.volumeTimer);
      this.volumeTimer = null;
      this.volumePending = null;
      this.volumeLastSent = Date.now();
      void this.changeVolume(clampLevel(level, 0));
    } else {
      if (this.brightnessTimer !== null) clearTimeout(this.brightnessTimer);
      this.brightnessTimer = null;
      this.brightnessPending = null;
      this.brightnessLastSent = Date.now();
      void this.changeBrightness(clampLevel(level, 1));
    }
  }

  /** @param {number} level */
  async changeVolume(level) {
    try {
      this.sound.value = await backend().call.setVolume(level);
      this.soundError.value = "";
    } catch (error) {
      this.soundError.value = messageOf(error);
    }
  }

  /** @param {number} level */
  async changeBrightness(level) {
    try {
      this.brightness.value = await backend().call.setBrightness(level);
      this.brightnessError.value = "";
    } catch (error) {
      this.brightnessError.value = messageOf(error);
    }
  }

  async changeMute() {
    const sound = this.sound.value;
    if (sound === null || this.soundBusy.value) return;
    this.soundBusy.value = true;
    this.soundError.value = "";
    try {
      this.sound.value = await backend().call.setMuted(!sound.muted);
    } catch (error) {
      this.soundError.value = messageOf(error);
    } finally {
      this.soundBusy.value = false;
    }
  }

  /** @param {number} seconds */
  async changeScreenOff(seconds) {
    if (this.screenBusy.value) return;
    this.screenBusy.value = true;
    this.screenError.value = "";
    try {
      this.screen.value = await backend().call.setScreenOffSeconds(seconds);
    } catch (error) {
      this.screenError.value = messageOf(error);
    } finally {
      this.screenBusy.value = false;
    }
  }

  /** @param {string} lockOn */
  async changeLockOn(lockOn) {
    if (this.screenBusy.value) return;
    this.screenBusy.value = true;
    this.screenError.value = "";
    try {
      this.screen.value = await backend().call.setLockOn(lockOn);
    } catch (error) {
      this.screenError.value = messageOf(error);
    } finally {
      this.screenBusy.value = false;
    }
  }

  async changeBlocking() {
    const privacy = this.privacy.value;
    if (privacy === null || this.privacyBusy.value) return;
    this.privacyBusy.value = true;
    this.privacyError.value = "";
    try {
      this.privacy.value = await backend().call.setBlocking(!privacy.blocking);
    } catch (error) {
      this.privacyError.value = messageOf(error);
    } finally {
      this.privacyBusy.value = false;
    }
  }

  /** @param {string} outputName @param {number} scale */
  async changeScale(outputName, scale) {
    const key = outputName + ":scale";
    this.displayBusy.value = new Set([...this.displayBusy.value, key]);
    const errors = new Map(this.displayErrors.value);
    errors.delete(key);
    this.displayErrors.value = errors;
    try {
      this.display.value = await backend().call.setScale(outputName, scale);
    } catch (error) {
      this.displayErrors.value = new Map(this.displayErrors.value).set(key, messageOf(error));
    } finally {
      this.displayBusy.value = new Set([...this.displayBusy.value].filter((entry) => entry !== key));
    }
  }

  /** @param {string} outputName @param {import("../../../contract.ts").DisplayMode} mode */
  async changeMode(outputName, mode) {
    const key = outputName + ":mode";
    this.displayBusy.value = new Set([...this.displayBusy.value, key]);
    const errors = new Map(this.displayErrors.value);
    errors.delete(key);
    this.displayErrors.value = errors;
    try {
      this.display.value = await backend().call.setMode(outputName, mode.width, mode.height);
    } catch (error) {
      this.displayErrors.value = new Map(this.displayErrors.value).set(key, messageOf(error));
    } finally {
      this.displayBusy.value = new Set([...this.displayBusy.value].filter((entry) => entry !== key));
    }
  }

  async beginCheck() {
    this.updatesBusy.value = true;
    this.updatesError.value = "";
    try {
      this.updates.value = await backend().call.checkUpdates();
    } catch (error) {
      this.updatesError.value = messageOf(error);
    } finally {
      this.updatesBusy.value = false;
      this.scheduleUpdatesPoll();
    }
  }

  async beginInstall() {
    this.updatesBusy.value = true;
    this.updatesError.value = "";
    try {
      this.updates.value = await backend().call.installUpdate();
    } catch (error) {
      this.updatesError.value = messageOf(error);
    } finally {
      this.updatesBusy.value = false;
      this.scheduleUpdatesPoll();
    }
  }

  async doRestart() {
    this.updatesBusy.value = true;
    this.updatesError.value = "";
    try {
      await backend().call.restart();
    } catch (error) {
      this.updatesError.value = messageOf(error);
    } finally {
      this.updatesBusy.value = false;
      this.updatesConfirm.value = false;
    }
  }

  stopUpdatesPoll() {
    if (this.updatesTimer !== null) {
      clearTimeout(this.updatesTimer);
      this.updatesTimer = null;
    }
  }

  scheduleUpdatesPoll() {
    const updates = this.updates.value;
    if (this.updatesTimer !== null) return;
    if (updates === null || (updates.state !== "checking" && updates.state !== "installing")) return;
    this.updatesTimer = setTimeout(async () => {
      this.updatesTimer = null;
      if (this.page.value !== "updates") return;
      try {
        this.updates.value = await backend().call.updates();
        this.updatesError.value = "";
      } catch (error) {
        this.updatesError.value = messageOf(error);
      }
      this.scheduleUpdatesPoll();
    }, 2000);
  }

  async loadSecurity() {
    try {
      this.security.value = await backend().call.security();
      this.securityError.value = "";
    } catch (error) {
      this.securityError.value = messageOf(error);
    }
    this.followSecurity();
  }

  stopSecurity() {
    if (this.securityTimer !== null) clearTimeout(this.securityTimer);
    this.securityTimer = null;
  }

  followSecurity() {
    this.stopSecurity();
    const state = this.security.value;
    if (state === null || state.state !== "working") return;
    this.securityTimer = setTimeout(async () => {
      this.securityTimer = null;
      try {
        this.security.value = await backend().call.security();
        this.securityError.value = "";
        const current = this.security.value;
        if (current.state === "idle" && this.wantKey) {
          this.wantKey = false;
          this.recoveryKey.value = await backend().call.takeRecoveryKey();
          if (this.recoveryKey.value.length === 0) this.securityError.value = "The recovery key was made but could not be read.";
        }
        if (current.state === "error") this.wantKey = false;
      } catch (failure) {
        this.securityError.value = messageOf(failure);
      }
      this.followSecurity();
    }, 1000);
  }

  /** @param {boolean} setting */
  openPinForm(setting) {
    this.securityForm.value = { kind: "pin", current: "", pin: "", repeat: "", error: "", setting };
  }

  openRemovePin() {
    this.securityForm.value = { kind: "pin", current: "", pin: "", repeat: "", error: "" };
  }

  openRecoveryForm() {
    this.securityForm.value = { kind: "recovery", current: "", pin: "", repeat: "", error: "" };
  }

  openPowerwashForm() {
    this.securityForm.value = { kind: "powerwash", current: "", pin: "", repeat: "", error: "" };
  }

  cancelSecurityForm() {
    this.securityForm.value = null;
  }

  /** @param {"current" | "pin" | "repeat"} field @param {string} value */
  setSecurityField(field, value) {
    const form = this.securityForm.value;
    if (form !== null) this.securityForm.value = { ...form, [field]: value };
  }

  async submitSecurity() {
    const form = this.securityForm.value;
    const state = this.security.value;
    if (form === null || state === null) return;
    const hasPin = state.unlock === "tpm+pin";
    try {
      if (form.kind === "pin") {
        const error = pinError(form.pin, form.repeat);
        if (error.length > 0) {
          this.securityForm.value = { ...form, error };
          return;
        }
        this.security.value = await backend().call.setPin(form.pin, hasPin ? form.current : "");
      } else if (form.kind === "recovery") {
        this.recoveryKey.value = "";
        this.wantKey = true;
        this.security.value = await backend().call.createRecoveryKey(hasPin ? form.current : "");
      } else {
        await backend().call.powerwash();
        this.security.value = { ...state, state: "working", message: "powerwash" };
      }
      this.securityForm.value = null;
      this.securityError.value = "";
    } catch (failure) {
      const current = this.securityForm.value;
      if (current !== null) this.securityForm.value = { ...current, error: messageOf(failure) };
    }
    this.followSecurity();
  }

  clearRecoveryKey() {
    this.recoveryKey.value = "";
  }

  /** @param {string} title @param {Choices} options @param {number | string} current @param {(value: number | string) => Promise<void> | void} pick */
  openChoice(title, options, current, pick) {
    this.choice.value = { title, options, current, pick };
  }

  closeChoice() {
    this.choice.value = null;
  }

  /** @param {number | string} value */
  async pickChoice(value) {
    const choice = this.choice.value;
    if (choice === null) return;
    this.choice.value = null;
    await choice.pick(value);
  }

  async runSetup() {
    const path = "../controllers/onboarding.js";
    const module = /** @type {{ default: { start: () => void } }} */ (await import(path));
    module.default.start();
  }

  /** @param {string} title @param {Choices} choices @param {number | string} current @param {(value: number | string) => Promise<void> | void} pick */
  openScreenChoice(title, choices, current, pick) {
    this.openChoice(title, choices, current, pick);
  }
}

export default new Settings();
