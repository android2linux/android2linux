/**
 * @file The messages between the shell page and the backend. Both sides import this for its
 * types only.
 */

/** What the page may call. */
export interface Api {
  systemInfo(): SystemInfo;
  /** The person at the machine: their full name and their picture, if there is one. */
  me(): Me;
  /** Remember the name and picture chosen during setup; the picture is a data URL or null. */
  setMe(input: MeInput): Me;
  /** Host names to block, lowercased from the image's hosts-format list; empty means none. */
  blocklist(): string[];
  /** The hosts of the sites the person pinned on Start, whose notifications the shell catches. */
  setNotifyHosts(hosts: string[]): boolean;
  /** What Chromium reports about the GPU; `chrome://gpu` cannot open in a controlled frame. */
  gpuInfo(): GpuInfo;
  /** The places Files shows, those that exist under the home. */
  places(): Place[];
  /** A folder's entries; `path` is relative to the home ("" is the home itself). */
  listDir(path: string): Listing;
  /** Make a folder at `path` (its parent must exist); answers the parent's new listing. */
  makeDir(path: string): Listing;
  /** Give the file or folder at `path` the name `name` in the same folder; answers that folder's listing. */
  rename(path: string, name: string): Listing;
  /** Delete the file or folder (with what it holds) at `path`; answers the parent's listing. */
  remove(path: string): Listing;
  /** The space of the filesystem the home is on. */
  storage(): Storage;
  /** The Camera app's viewfinder page, served by the shell's own loopback server. */
  cameraUrl(): string;
  /** Take a photo with the camera at its full size and save it to Pictures: its path relative to
   * the home, and the viewfinder's last frame as a JPEG data URL for a thumbnail. */
  takePhoto(): Photo;
  /** Every photo in Pictures, newest first. */
  photos(): PhotoEntry[];
  /** Small square-ish thumbnails (the long side 256 px) as JPEG data URLs, for these names. */
  photoThumbs(names: string[]): PhotoThumb[];
  /** A photo at screen size (the long side 1600 px at most) as a JPEG data URL. */
  photoView(name: string): string;
  /** Move a photo to the Trash (freedesktop: ~/.local/share/Trash); answers the photos left. */
  deletePhoto(name: string): PhotoEntry[];
  /** Every album under the home's Music folder, grouped by their tags, with their tracks. */
  musicLibrary(): MusicAlbum[];
  /** Small covers (the long side 512 px) as JPEG data URLs, for these album ids. */
  musicCovers(albumIds: string[]): MusicCover[];
  /** A loopback URL the page's <audio> can load for this track; "" when it is not there. */
  musicStream(trackId: string): string;
  /**
   * The track's bytes, for the page to play from a blob: URL: the installed app cannot load media
   * from an http: address, the loopback's included. Empty data when it is not there.
   */
  musicTrack(trackId: string): MusicTrackData;
  /** The phone's cameras and the one in use. */
  cameras(): Cameras;
  /** Use another camera; the viewfinder comes back on it. */
  selectCamera(id: string): Cameras;
  /** Type text into what has focus, as a hardware keyboard would (the shell's own keyboard on a
   * phone): a field in the shell's page or in a tab. */
  insertText(text: string): boolean;
  /** Press one key there: "Backspace", "Enter", "ArrowLeft", "ArrowRight" or "Tab". */
  pressKey(key: string): boolean;
  /** The battery for the status bar; `present` is false on a machine without one. */
  battery(): Battery;
  /** The mobile network for the status bar; `present` is false without a modem or ModemManager. */
  modem(): Modem;
  /** Whether a modem with messaging is available (mmcli and a modem). */
  messagesAvailable(): boolean;
  /** One row per number, the last message's first line, most recent first. */
  conversations(): Conversation[];
  /** A number's messages, oldest first; reading them marks them read. */
  conversation(number: string): Message[];
  /** Send an SMS; a validation or modem failure answers `ok: false` with a plain reason. */
  sendMessage(number: string, text: string): SendResult;
  /** The person's contacts, as the store holds them. */
  contacts(): Contact[];
  /** Add (id "") or change a contact; answers the whole store. */
  saveContact(contact: Contact): Contact[];
  /** Remove a contact; answers the store without it. */
  deleteContact(id: string): Contact[];
  /** Add the cards of a .vcf file under the home, merging cards with a known name. */
  importContacts(path: string): { added: number; contacts: Contact[] };
  /** The current call, the recent calls (newest first) and the call audio. */
  calls(): CallsState;
  /** Place a call; an invalid number answers a call that never started. */
  dial(number: string): CallInfo;
  /** Answer the ringing call. */
  answer(): void;
  /** Hang up the current call; a ringing one is declined. */
  hangup(): void;
  /** Send DTMF tones, one digit at a time; only 0-9, * and #. */
  sendTones(digits: string): void;
  /** Set the call's audio; the loudspeaker stays the only route. */
  setCallAudio(speaker: boolean, muted: boolean): CallAudio;
  // Tasks. Each change answers the whole store and the backend emits "tasks" with it.
  /** Today's duties, today's and overdue tasks, and the projects, tasks and duties behind them. */
  tasks(): TasksState;
  addTask(input: TaskInput): TasksState;
  /** Read the day and the time from a phrase (English or Portuguese) and add it. */
  addTaskFromText(text: string, project?: string | null): TasksState;
  updateTask(id: string, patch: TaskPatch): TasksState;
  toggleTask(id: string): TasksState;
  deleteTask(id: string): TasksState;
  addProject(input: ProjectInput): TasksState;
  updateProject(id: string, patch: ProjectPatch): TasksState;
  /** Remove the project; its tasks stay, with no project. */
  deleteProject(id: string): TasksState;
  addDuty(input: DutyInput): TasksState;
  updateDuty(id: string, patch: DutyPatch): TasksState;
  /** Tick or untick a duty for today; the run of due days follows. */
  toggleDuty(id: string): TasksState;
  deleteDuty(id: string): TasksState;
  /** Send the reminder again in `minutes`; false when the reminder is not one of today's. */
  snooze(kind: "task" | "duty", id: string, minutes: number): boolean;
  // Store. The catalogue is cached for an hour; every change answers the installed list and the
  // backend emits "installed" with it.
  /** The apps the catalogue offers, from the hour's cache or the network; refresh fetches again. */
  storeCatalogue(refresh: boolean): Catalogue;
  /** The apps installed on this machine, newest last. */
  installedApps(): Installed[];
  /** Add an app or replace the one with the same id (keeping its addedAt); an invalid app, or one of kind "shell", is refused unchanged. */
  installApp(app: App, choice: InstallChoice): Installed[];
  /** Change what an installed app was allowed, its tile and its notifications. */
  updateInstalled(id: string, choice: InstallChoice): Installed[];
  /** Remove an app and clear the site's stored data; answers the installed list without it. */
  uninstallApp(id: string): Installed[];
  /** The installed app's phone layout, for the page to inject into its frame. */
  appAdapter(id: string): AdapterCode;
  /** Where an installed Light app is served, for the page to open in its frame; "" when it is not one */
  appOrigin(id: string): string;
  /** Every lockscreen package this machine has: the system's first, then the person's, each once. */
  lockLooks(): App[];
  /** Every home package this machine has: the system's first, then the person's, each once. */
  homeLooks(): App[];
  /** What "Add a site" learns from a page: kind "pwa" when it has a web manifest, "site" otherwise. */
  inspectSite(url: string): App;
  /** Turn the screen off or on (the power key, idle); false without a sway session. */
  setScreen(on: boolean): boolean;
  /** End the graphical session: back to the login screen; false without a sway session. */
  leaveSession(): boolean;
  /** Restart the machine through logind; false when it refused. */
  restart(): boolean;
  /** Power the machine off through logind; false when it refused. */
  powerOff(): boolean;
  /** Whether the lock asks for a PIN: the user has a password and unix_chkpwd is installed. */
  pinRequired(): boolean;
  /** Check a PIN against the user's password, with the backend's rate limit. */
  unlock(pin: string): Unlock;

  // Quick settings. Every change answers the device's new state.
  /** The screen's brightness; `present` is false on a machine without a backlight. */
  brightness(): Brightness;
  /** Set the brightness (0–100); never quite dark enough to make the screen unreadable. */
  setBrightness(level: number): Brightness;
  /** The default audio sink's volume; `present` is false when there is no sink. */
  volume(): Volume;
  /** Set the volume (0–100). */
  setVolume(level: number): Volume;
  /** Mute or unmute the default sink. */
  setMuted(muted: boolean): Volume;
  /** A short vibration for a touch on the shell's own buttons (feedbackd's carlos-tap, which the phone's theme defines); false when none went. */
  haptic(): boolean;
  /** Wi-Fi's radio and link state; never the network's name. */
  wifi(): Wifi;
  /** Turn the Wi-Fi radio on or off. */
  setWifi(on: boolean): Wifi;
  /** The Wi-Fi networks in reach; names are private and never logged. */
  wifiNetworks(): WifiNetworks;
  /** Join a network; a password goes to nmcli's stdin, never its command line. */
  joinWifi(ssid: string, password: string): WifiJoin;
  /** Whether a modem is present and its data connection is up. */
  mobileData(): MobileData;
  /** Bring the modem's data connection up or down. */
  setMobileData(on: boolean): MobileData;
  /** The access points the provider database lists for the SIM's home carrier. */
  mobileApns(): MobileApns;
  /** Choose the access point: carlOS's automatic choice, one from the list, or the person's own. */
  setMobileApn(choice: MobileApnChoice): MobileData;
  /** Every radio is off (Wi-Fi and the modem's wwan radio). */
  airplane(): Airplane;
  /** Turn every radio off or on. */
  setAirplane(on: boolean): Airplane;

  // Settings. Every page answers its whole state; a change answers the page's new state.
  /** The network as the system has it: interfaces (loopback left out), DNS, whether it is online. */
  network(): Network;
  /** The outputs the compositor drives, with their modes (from sway's IPC). */
  display(): Display;
  /** Scale an output (1, 1.25, 1.5, 1.75, 2); answers the new state. */
  setScale(output: string, scale: number): Display;
  /** Set an output's mode to one of its modes; answers the new state. */
  setMode(output: string, width: number, height: number): Display;
  /** Blocking and what sites may ask for. */
  privacy(): Privacy;
  /** Screen off after and Lock, as kept across restarts. */
  screenSettings(): ScreenSettings;
  /** Screen off after this many seconds untouched (0, 30, 60, 120, 300 or 600); answers the new state. */
  setScreenOffSeconds(seconds: number): ScreenSettings;
  /** Lock when the screen turns off ("screen-off") or only with the power key ("power-key"); answers the new state. */
  setLockOn(lockOn: string): ScreenSettings;
  /** Turn host blocking on or off (kept across restarts); answers the new state. The page
   * fetches blocklist() again after it: it is empty while blocking is off. */
  setBlocking(on: boolean): Privacy;
  /** The system's version and its updates (systemd-sysupdate, A/B). */
  updates(): Updates;
  /** Ask the update server whether a newer version exists; answers at once with state
   * "checking" and the page polls updates() until it settles. */
  checkUpdates(): Updates;
  /** Download and install the newer version into the other slot; same polling as a check. */
  installUpdate(): Updates;
  /** What the About page shows. */
  about(): About;
  // Terminal: a login shell in the development environment (nixos/devvm.nix); its output and
  // its end arrive as "terminal" events.
  terminalStatus(): TerminalStatus;
  terminalOpen(cols: number, rows: number): string;
  terminalWrite(id: string, data: string): void;
  terminalResize(id: string, cols: number, rows: number): void;
  terminalClose(id: string): void;
  // Security: the data partition's encryption, changed through the root runner (nixos/data.nix);
  // a change answers "working" at once, and security() follows it.
  security(): SecurityState;
  /** A PIN to type at boot, 4 to 32 digits, or "" for the TPM alone; `current` is the PIN in use. */
  setPin(pin: string, current: string): SecurityState;
  createRecoveryKey(current: string): SecurityState;
  /** The recovery key just made, once; "" when there is none. */
  takeRecoveryKey(): string;
  /** Erase the data partition and restart. */
  powerwash(): boolean;
}

export interface NetworkInterface {
  name: string;
  kind: "wired" | "wireless" | "other";
  /** "routable" (online), "carrier", "no-carrier", "off", ... as networkd says, or the kernel's operstate. */
  state: string;
  mac: string;
  /** "10.0.2.15/24", "fe80::.../64" */
  addresses: string[];
  gateway: string;
  /** "DHCP" or "static" or "". */
  method: string;
}

export interface Network {
  interfaces: NetworkInterface[];
  dns: string[];
  online: boolean;
}

export interface DisplayMode {
  width: number;
  height: number;
  /** Hz, e.g. 60. */
  refresh: number;
}

export interface Output {
  name: string;
  /** Make and model as the output reports them, e.g. "Red Hat, Inc. QEMU Monitor". */
  description: string;
  current: DisplayMode;
  modes: DisplayMode[];
  scale: number;
}

export interface Display {
  outputs: Output[];
}

export interface Privacy {
  blocking: boolean;
  /** Hosts in the list. */
  hosts: number;
  /** Site permissions as they are today: a fixed list, each "block", "ask" or "allow". */
  permissions: { name: string; setting: "block" | "ask" | "allow"; note: string }[];
}

export interface ScreenSettings {
  /** Seconds untouched before the screen turns off by itself; 0 is never. */
  screenOffSeconds: number;
  /** "screen-off" locks whenever the screen goes off; "power-key" only with the power key. */
  lockOn: "screen-off" | "power-key";
}

export interface Updates {
  /** The running version (IMAGE_VERSION in /etc/os-release), e.g. "20261120". */
  current: string;
  /** A newer version the server offers, "" when none is known. */
  available: string;
  /** "idle" | "checking" | "installing" | "installed" (restart to use it) | "error" */
  state: "idle" | "checking" | "installing" | "installed" | "error";
  /** What went wrong, for "error"; otherwise "". */
  message: string;
  /** When the last check finished, ms since the epoch; 0 when never. */
  checked: number;
  /** The update server's address, from the image. */
  server: string;
}

export interface About {
  name: string;
  version: string;
  /** The system is read-only and its store verified as it loads (dm-verity). */
  sealed: boolean;
  hostname: string;
  kernel: string;
  uptime: number;
  memory: { total: number; available: number };
  storage: Storage;
}

/**
 * Paths between the page and the backend are relative to the user's home, "/"-separated, with
 * no leading "/", no "." or ".." segment and no NUL. The backend refuses anything else, and any
 * path whose real location (symlinks resolved) is outside the home, with an error the page shows.
 */
export interface Place {
  id: "home" | "downloads" | "documents" | "music" | "pictures";
  /** What the page shows: "Home", "Downloads", ... */
  name: string;
  /** Relative to the home: "" for the home, "Downloads", ... */
  path: string;
}

export interface Entry {
  name: string;
  kind: "folder" | "file";
  /** Bytes; 0 for a folder. */
  size: number;
  /** Last modification, milliseconds since the epoch. */
  modified: number;
  /** What the file is, from its extension: "Folder", "PNG image", "PDF document", "File", ... */
  type: string;
}

export interface Listing {
  /** The folder listed, relative to the home. */
  path: string;
  /** Folders first, then files, each by name (case-insensitive). Hidden entries (".name") left out. */
  entries: Entry[];
}

export interface Battery {
  present: boolean;
  /** Percent, 0 to 100. */
  level: number;
  /** "unknown" when the kernel can't tell (a phone without a charger driver). */
  charging: "yes" | "no" | "unknown";
}

export interface Modem {
  present: boolean;
  /** The signal quality, percent, 0 to 100. */
  signal: number;
  /** "5G", "4G", "3G", "2G", or "" when the modem reports none. */
  tech: string;
  /** The operator's display name (e.g. "Claro"); never its identifiers. */
  operator: string;
  /** Mobile data is up: the modem is connected, not merely registered. */
  data: boolean;
}

/** One SMS as carlOS keeps it (its own copy; the modem's copy is never deleted). */
export interface Message {
  /** Stable key: the ModemManager SMS path and the message's time. */
  id: string;
  number: string;
  text: string;
  /** Milliseconds since the epoch. */
  at: number;
  /** Sent by this device rather than received. */
  mine: boolean;
  /** "received", "sent", "sending", "failed", ... as ModemManager says. */
  state: string;
  read: boolean;
}

/** A conversation's summary for the list. */
export interface Conversation {
  number: string;
  /** The last message's first line. */
  last: string;
  at: number;
  unread: number;
}

/** What sending an SMS answered: whether it went, and why not when it did not. */
export interface SendResult {
  ok: boolean;
  error: string;
}

export interface ContactNumber {
  number: string;
  /** "mobile", "home", "work" or "other". */
  kind: string;
}

export interface Contact {
  id: string;
  name: string;
  numbers: ContactNumber[];
  favorite: boolean;
}

export interface CallInfo {
  /** ModemManager's call object path. */
  id: string;
  number: string;
  /** From the contacts, or "" when unknown. */
  name: string;
  direction: "in" | "out";
  state: "ringing" | "dialing" | "active" | "held" | "ended";
  /** Milliseconds since the epoch. */
  startedAt: number;
  /** Milliseconds since the epoch; 0 until answered. */
  answeredAt: number;
}

export interface CallLogEntry {
  id: string;
  number: string;
  name: string;
  direction: "in" | "out";
  missed: boolean;
  at: number;
  seconds: number;
}

export interface CallAudio {
  available: boolean;
  speaker: boolean;
  muted: boolean;
}

export interface CallsState {
  current: CallInfo | null;
  log: CallLogEntry[];
  audio: CallAudio;
}

/** Anything the person is working on: a project groups tasks and gives them a colour. */
export interface Project {
  id: string;
  /** At most 60 characters. */
  name: string;
  /** "#rrggbb", from the fixed eight-colour palette unless one was given. */
  color: string;
  /** What the lock screen may show of it: task titles, counts, or nothing. */
  lock: "titles" | "counts" | "hidden";
  /** Milliseconds since the epoch. */
  created: number;
}

export interface Task {
  id: string;
  /** At most 200 characters. */
  title: string;
  /** The project's id, or null for the inbox. */
  project: string | null;
  /** Local date, "YYYY-MM-DD", or null. */
  due: string | null;
  /** Local time, "HH:MM", or null. */
  time: string | null;
  /** Planned for today even without a due date. */
  today: boolean;
  done: boolean;
  /** Milliseconds since the epoch, or null while open. */
  doneAt: number | null;
  /** Milliseconds since the epoch. */
  created: number;
}

/** Something that comes back daily or on some weekdays. */
export interface Duty {
  id: string;
  /** At most 200 characters. */
  title: string;
  /** Weekdays it is due: 0 is Sunday, 6 Saturday; all seven is every day. */
  days: number[];
  /** Local time, "HH:MM", or null. */
  time: string | null;
  /** The local date it was last done, "YYYY-MM-DD", or null. */
  doneOn: string | null;
  /** Consecutive due days done; a missed due day resets it to 0. */
  streak: number;
  /** Milliseconds since the epoch. */
  created: number;
}

/** One row of Today: a duty due today, or a task due today or overdue. */
export interface TodayItem {
  kind: "task" | "duty";
  id: string;
  title: string;
  /** "HH:MM" or null. */
  time: string | null;
  done: boolean;
  /** A task's project id, or null. */
  project: string | null;
}

/** The whole Tasks store and Today, as the page draws it. */
export interface TasksState {
  projects: Project[];
  tasks: Task[];
  duties: Duty[];
  /** Untimed items in creation order, then timed ones by time; `done`/`total` count these. */
  today: TodayItem[];
  done: number;
  total: number;
}

/** A task to add; the page leaves any field out it does not know. */
export interface TaskInput {
  title: string;
  project?: string | null;
  due?: string | null;
  time?: string | null;
  today?: boolean;
}

export interface TaskPatch {
  title?: string;
  project?: string | null;
  due?: string | null;
  time?: string | null;
  today?: boolean;
}

export interface ProjectInput {
  name: string;
  color?: string;
  lock?: "titles" | "counts" | "hidden";
}

export interface ProjectPatch {
  name?: string;
  color?: string;
  lock?: "titles" | "counts" | "hidden";
}

export interface DutyInput {
  title: string;
  /** Defaults to all seven days. */
  days?: number[];
  time?: string | null;
}

export interface DutyPatch {
  title?: string;
  days?: number[];
  time?: string | null;
}

/** A duty or task whose time has come; the page shows it as a banner. */
export interface ReminderEvent {
  kind: "task" | "duty";
  id: string;
  title: string;
  /** "HH:MM" the item is due. */
  time: string;
}

/** Every app carlOS knows, whatever its kind: the shell's own, a site, a PWA, a Light app. */
export interface App {
  /** [a-z0-9-]{1,40} */
  id: string;
  kind: "shell" | "site" | "pwa" | "light" | "lockscreen" | "home";
  /** 1 to 60 characters. */
  name: string;
  /** One line; at most 300 characters. */
  description: string;
  icon: AppIcon;
  /** "#rrggbb" or "": the tile's colour, and the bars'. */
  color: string;
  categories: string[];
  /** The screens it suits. */
  layouts: ("phone" | "desktop")[];
  /** site, pwa: its https URL. light: its bundle's index, an https URL or a path relative to the catalogue's base. shell: "". */
  entry: string;
  /** A desktop's window for it, or null for the default. */
  window: AppWindow | null;
  /** A site's phone layout, injected into its frame; null when it needs none. */
  adapter: AppAdapter | null;
  /** What it asks carlOS for: "notifications", "location", "files:pictures", "contacts:read", ... */
  uses: string[];
  /** Its version, "" when it has none (a site). */
  version: string;
  /** A lock screen's look; null for every other kind. */
  lock: LockLook | null;
  /** A home's look; null for every other kind. */
  home: HomeLook | null;
  source: "shell" | "catalogue" | "site" | "made";
  /** Where it was last checked to work, newest first. */
  tested: AppTest[];
}

/** A lock screen's look: the system theme it suggests ("" for none; it draws in whichever is chosen) and two files in its bundle: its mark (drawn by the shell over the PIN keypad) and a preview picture for Settings. */
export interface LockLook {
  theme: string;
  mark: string;
  preview: string;
}

/** A home's look: the system theme it suggests ("" for none; it draws in whichever is chosen), the choices it offers in Settings › Look (its layout, how it marks an app, ...), and a preview picture in its bundle for Settings. */
export interface HomeLook {
  theme: string;
  options: HomeOption[];
  preview: string;
}

/** One of a home's own settings: an id, its name in Settings, its choices and the one it starts with. */
export interface HomeOption {
  /** [a-z0-9-]{1,40} */
  id: string;
  /** 1 to 40 characters. */
  name: string;
  /** 2 to 8 choices. */
  choices: HomeChoice[];
  default: string;
}

export interface HomeChoice {
  /** [a-z0-9-]{1,40} */
  id: string;
  /** 1 to 40 characters. */
  name: string;
}

export interface AppIcon {
  /** An icon of the shell's own set, e.g. "music"; "" when none. */
  name: string;
  /** An https URL; "" when none. */
  url: string;
  /** A file beside the app's record (relative, e.g. "icon.png"); "" when none. */
  file: string;
  /** A letter or two drawn on the colour when there is no picture; "" when none. */
  text: string;
  /** Draw the letter dark (the colour is light). */
  ink: boolean;
}

export interface AppWindow {
  width: number;
  height: number;
  bare: boolean;
}

export interface AppAdapter {
  /** Paths relative to the app's folder in the catalogue; "" when none. */
  css: string;
  js: string;
  runAt: "document-idle" | "document-start";
}

export interface AppTest {
  date: string;
  device: string;
  os: string;
}

/** What the person chose at install: what they allowed of `uses`, a tile on Start, notifications. */
export interface InstallChoice {
  granted: string[];
  start: boolean;
  notifications: boolean;
}

export interface Installed extends App {
  granted: string[];
  start: boolean;
  notifications: boolean;
  /** Milliseconds since the epoch. */
  addedAt: number;
  updatedAt: number;
}

/** An installed app's phone layout as the page injects it: the code itself, not paths. */
export interface AdapterCode {
  css: string;
  js: string;
  runAt: "document-idle" | "document-start";
}

export interface Catalogue {
  /** The address relative paths in the records (icon.file, adapter, a light app's entry) are resolved against: "<base><id>/<path>". */
  base: string;
  apps: App[];
  /** The apps a fresh machine starts with, in the order to install them. */
  defaults: CatalogueDefault[];
  fetchedAt: number;
  offline: boolean;
}

/** One of the apps a fresh machine starts with, and whether it gets a tile on Start. */
export interface CatalogueDefault {
  /** An app's id in the catalogue. */
  id: string;
  /** Put a tile on Start; false keeps it in All apps only. */
  start: boolean;
}

export interface Brightness {
  present: boolean;
  /** Percent, 0 to 100. */
  level: number;
}

export interface Volume {
  present: boolean;
  /** Percent, 0 to 100. */
  level: number;
  muted: boolean;
}

export interface Wifi {
  present: boolean;
  /** The radio is on. */
  on: boolean;
  /** The radio is on and associated with a network. The network's name is never part of this. */
  connected: boolean;
}

/** One network in reach. Its name is the person's private data: show it, never log it. */
export interface WifiNetwork {
  ssid: string;
  /** Percent, 0 to 100. */
  signal: number;
  /** The network asks for a password. */
  secure: boolean;
  /** This device is connected to it. */
  active: boolean;
  /** The system already has a saved connection for it. */
  known: boolean;
}

export interface WifiNetworks {
  /** nmcli and a Wi-Fi device are present. */
  present: boolean;
  /** The Wi-Fi radio is on. */
  on: boolean;
  /** The connected network first, then the strongest; hidden networks are left out. */
  networks: WifiNetwork[];
}

/** A join's answer: whether it went, and a plain reason when it did not. */
export interface WifiJoin {
  ok: boolean;
  error: string;
}

export interface MobileData {
  present: boolean;
  /** The modem's data connection is up. */
  on: boolean;
  /**
   * Why data is not up, when it cannot be: no SIM; the SIM waits for its PIN; no access point
   * known for the carrier (the person picks or types one); several carriers share the SIM's network
   * and none is known to be this one (the person picks); the modem is waiting before it tries again
   * after failed attempts; the connection failed otherwise. "" when it is up, or off by choice.
   */
  problem: "" | "no-sim" | "sim-locked" | "no-apn" | "choose-apn" | "throttled" | "failed";
  /** The SIM's home carrier, never the network it roams on: its name and MCC+MNC ("" for none). */
  carrier: MobileCarrier;
  /** The access point the connection uses. */
  apn: MobileApn;
}

export interface MobileCarrier {
  name: string;
  /** MCC and MNC, as "72405". */
  code: string;
}

export interface MobileApn {
  /** "auto": carlOS chooses from the SIM's home carrier; "manual": the person chose or typed it. */
  mode: "auto" | "manual";
  /** The APN, "" when none is set. */
  name: string;
  username: string;
  /** Whether a password is set; the password itself never leaves the backend. */
  hasPassword: boolean;
  /** "" leaves it to NetworkManager (both, falling back). */
  ipType: "" | "ipv4" | "ipv6" | "ipv4v6";
}

/** An access point the provider database lists. Its username and password are the carrier's published ones. */
export interface MobileApnEntry {
  /** The provider's name as the database has it (several may share one MCC+MNC). */
  provider: string;
  apn: string;
  username: string;
  password: string;
}

export interface MobileApns {
  carrier: MobileCarrier;
  entries: MobileApnEntry[];
}

export type MobileApnChoice =
  | { mode: "auto" }
  | { mode: "manual"; apn: string; username: string; password: string; ipType: "" | "ipv4" | "ipv6" | "ipv4v6" };

export interface Airplane {
  present: boolean;
  on: boolean;
}

export interface Storage {
  /** Bytes. */
  total: number;
  free: number;
}

/** The phone's cameras, by libcamera's id for each, and the one in use (empty: none). */
export interface Cameras {
  current: string;
  cameras: { id: string; label: string }[];
}

/** A photo the camera took. */
export interface Photo {
  /** Relative to the home: `Pictures/IMG_YYYYMMDD_HHMMSS.jpg`. */
  path: string;
  /** The viewfinder's last frame, a JPEG data URL; empty when there was none. */
  preview: string;
}

export interface PhotoEntry {
  /** The file's name in Pictures (no folders). */
  name: string;
  /** When it was taken, ms since 1970: from an IMG_YYYYMMDD_HHMMSS name, else the file's mtime. */
  takenAt: number;
  width: number;
  height: number;
  /** The camera that took it ("Ultrawide · 8 MP"), or "" when unknown. */
  camera: string;
  bytes: number;
}

export interface PhotoThumb {
  name: string;
  data: string;
}

/** One track in the Music app: an opaque id, its tags, and its length. */
export interface MusicTrack {
  /** Opaque to the page: never a file path. */
  id: string;
  title: string;
  artist: string;
  /** Its number on the album, 0 when the tags do not say. */
  track: number;
  /** Seconds. */
  duration: number;
}

/** An album made from the tracks' tags. */
export interface MusicAlbum {
  id: string;
  name: string;
  artist: string;
  /** 0 when the tags do not say. */
  year: number;
  /** In track order: the track number, then the title. */
  tracks: MusicTrack[];
}

/** An album's cover, small enough for the page. */
export interface MusicTrackData {
  /** Its media type, e.g. "audio/ogg". */
  type: string;
  /** The file, base64. */
  data: string;
}

export interface MusicCover {
  albumId: string;
  /** A JPEG data URL, at most about 512 px on its long side. */
  data: string;
}

/** The lock's answer to a PIN: whether it was right, and how long every try is refused for. */
export interface Unlock {
  ok: boolean;
  /** Seconds left of the 30 s wait after five wrong tries; 0 when there is none. */
  wait: number;
}

export interface SystemInfo {
  hostname: string;
  uptime: number;
  kernel: string;
}

/** Who is using the machine: their full name and their picture as a data URL, or null. */
export interface Me {
  name: string;
  picture: string | null;
}

/** What the setup asks the backend to remember about the person. */
export interface MeInput {
  name: string;
  /** A data URL, or null for no picture. */
  picture: string | null;
}

export interface GpuInfo {
  renderer: string;
  vendor: string;
  /** Whether compositing runs on the GPU rather than a software fallback. */
  hardware: boolean;
  /** Chromium's feature status map, e.g. `{ "gpu_compositing": "enabled" }`. */
  features: Record<string, string>;
}

export interface DownloadEvent {
  id: string;
  url: string;
  file: string;
  state: "started" | "progress" | "done" | "failed";
  received: number;
  total: number;
}

/** Whether a development environment is reachable for the Terminal, and how. */
/** The data partition's encryption, as its LUKS header says. */
export interface SecurityState {
  encrypted: boolean;
  /** What opens it at boot: this machine's TPM, the TPM and a PIN, or nothing known. */
  unlock: "tpm" | "tpm+pin" | "none";
  recoveryKey: boolean;
  /** How the last change went: the runner is "working" until it reports. */
  state: "idle" | "working" | "error";
  message: string;
}

export interface TerminalStatus {
  available: boolean;
  /** "vm": cloud-hypervisor's vsock; "direct": the agent's own socket (a container); "none". */
  mode: "vm" | "direct" | "none";
}

/** A terminal session's output, or its end, pushed to the page. */
export interface TerminalEvent {
  id: string;
  kind: "data" | "exit";
  /** Output for "data"; "" for "exit". */
  data: string;
  /** The shell's exit status for "exit" (-1 when the connection ended without one); 0 for "data". */
  status: number;
}

/** What the backend pushes to the page. */
/** One notification a pinned site's page asked to show, caught in its own frame. */
export interface SiteNotificationEvent {
  /** The frame's own origin, taken from its URL; e.g. "https://web.whatsapp.com". */
  origin: string;
  /** The sender, at most 120 characters. */
  title: string;
  /** The message, at most 300 characters. */
  body: string;
  /** The notification's tag, at most 100 characters. */
  tag: string;
  /** Milliseconds since the epoch. */
  at: number;
}

export interface Events {
  /** The backend sends none: the tests send one to check that events reach the page. */
  tick: number;
  open: string;
  download: DownloadEvent;
  siteNotification: SiteNotificationEvent;
  /** The screen went off (false) or on (true): the power key or idle. */
  screen: boolean;
  /** The power key was held: the session's power-key script sends it. */
  powerHold: boolean;
  /** A volume key changed the volume: the session's volume-key script asks for it, the page shows the level. */
  volumeKey: Volume;
  /** Volume down and the power key took a screenshot: its file, in Pictures. */
  screenshot: string;
  /** A screenshot is about to be taken: the page takes its passing banner and level off the screen. */
  screenshotPrepare: boolean;
  /** The power key is turning the screen off in a moment: the page fades it to black first. */
  screenFading: boolean;
  terminal: TerminalEvent;
  /** The whole Tasks store after a change. */
  tasks: TasksState;
  /** The installed apps after an install, an update or an uninstall. */
  installed: Installed[];
  /** A duty or timed task whose time has come, once a day or again after a snooze. */
  reminder: ReminderEvent;
  /** The current call whenever it changes, null when there is none. */
  call: CallInfo | null;
  /** The recent calls, newest first, whenever the log changes. */
  callLog: CallLogEntry[];
  /**
   * The home's topics, for Metro's Start: an offer an app makes (null for none), the week's
   * running, whether there is a Workshop. Only the demo sends them today; a tile without one is a
   * door to its app.
   */
  suggested: HomeSuggestion | null;
  runs: HomeRuns | null;
  workshop: boolean;
}

/** An offer an app makes on the home: what, from which app, and why now. */
export interface HomeSuggestion {
  offer: string;
  from?: string;
  why?: string;
}

/** The week's running, as the home shows it. */
export interface HomeRuns {
  distance: number;
  unit?: string;
  period?: string;
}

/** What the page sends to the backend. */
export interface PageEvents {
  shown: string;
}
