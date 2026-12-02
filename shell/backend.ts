/**
 * @file The os shell backend: serves the shell page, starts Chromium through chromium-launch
 * over its DevTools pipe, and answers the page through light's desktop bridge. Compiled by
 * scriptc into a native executable; never run under node.
 */
import { homedir, hostname, release, uptime } from "node:os";
import { dirname, join } from "node:path";
import { ChromiumApp } from "./src/app.ts";
import { Files } from "./src/files.ts";
import { Photos } from "./src/photos.ts";
import { Music } from "./src/music.ts";
import { Camera } from "./src/camera.ts";
import { Settings } from "./src/settings.ts";
import { Terminals } from "./src/terminal.ts";
import { Security } from "./src/security.ts";
import { battery } from "./src/power.ts";
import { modem } from "./src/modem.ts";
import { Messages } from "./src/messages.ts";
import { Contacts } from "./src/contacts.ts";
import { Calls } from "./src/calls.ts";
import { Tasks } from "./src/tasks.ts";
import { Store } from "./src/store.ts";
import { leaveSession, powerOff, restart, setScreen, watchScreen } from "./src/session.ts";
import { Auth } from "./src/auth.ts";
import { Me } from "./src/me.ts";
import { Devices } from "./src/devices.ts";
import { Network } from "./src/network.ts";
import type { MeInput, SystemInfo } from "./contract.ts";

const valueAfter = (args: string[], name: string): string => {
  const at = args.indexOf(name);
  return at >= 0 && at + 1 < args.length ? args[at + 1] : "";
};

const args = process.argv.slice(2);
const launcher = valueAfter(args, "--launcher") || "/usr/bin/chromium-launch";
const chromium = valueAfter(args, "--chromium") || "/usr/bin/chromium";
const userDataDir = valueAfter(args, "--user-data-dir") || "/tmp/carlos-profile";
const downloadsArg = valueAfter(args, "--downloads");
const home = valueAfter(args, "--home") || "/var/lib/carlos/home";
const blocklistArg = valueAfter(args, "--blocklist");
const settingsArg = valueAfter(args, "--settings") || "/var/lib/carlos/settings.json";
const requestsArg = valueAfter(args, "--requests") || "/var/lib/carlos/requests";
const updateStateArg = valueAfter(args, "--update-state") || "/run/carlos/update.json";
const webArg = valueAfter(args, "--web");
const web = webArg.length > 0 ? webArg : join(dirname(process.execPath), "web");
const dash = args.indexOf("--");
// Chromium's flags: those after `--`, then any in CARLOS_CHROMIUM_FLAGS (space-separated), which a
// development image's drop-in sets to try GPU and rendering options without a rebuild.
const extraFlags = (process.env.CARLOS_CHROMIUM_FLAGS ?? "").split(" ").filter((flag) => flag.length > 0);
const flags = [...(dash >= 0 ? args.slice(dash + 1) : []), ...extraFlags];
const iwa = !args.includes("--no-iwa");
// The phone's session places the window itself and wants no fullscreen request (see ChromiumApp).
const windowed = args.includes("--windowed");

// The shell's own loopback port: fixed, because the installed app remembers its origin.
const iwaPort = Number(valueAfter(args, "--iwa-port") || "8471");
const camera = new Camera();
const music = new Music(home);
const app = new ChromiumApp({ web, launcher, chromium, userDataDir, downloads: downloadsArg.length > 0 ? downloadsArg : undefined, blocklist: blocklistArg.length > 0 ? blocklistArg : undefined, settings: settingsArg, flags, iwa, iwaPort, camera, music, windowed });
const files = new Files(home);
const photos = new Photos(home);
const settings = new Settings({ settingsFile: settingsArg, requestsDir: requestsArg, updateState: updateStateArg, blocklist: blocklistArg.length > 0 ? blocklistArg : undefined, home });
const devices = new Devices();
const network = new Network();
const auth = new Auth();
const me = new Me({ home, stateDir: join(homedir(), ".local", "share", "carlos") });
// carlOS's own copy of the SMS the modem holds lives beside the browser's profile.
const messages = new Messages({ dir: dirname(userDataDir) });
// Contacts and the call log live there too, and a call's changes push events to the page.
const contacts = new Contacts({ dir: dirname(userDataDir), home });
const calls = new Calls({
  dir: dirname(userDataDir),
  contacts,
  emitCall: (call) => app.emit("call", call),
  emitLog: (log) => app.emit("callLog", log),
});
// The person's projects, tasks and duties live beside it too, and push reminder events.
const tasks = new Tasks({
  dir: dirname(userDataDir),
  emitTasks: (state) => app.emit("tasks", state),
  emitReminder: (reminder) => app.emit("reminder", reminder),
});

// The Store's catalogue cache and installed apps live under the person's home, and every change
// pushes the new list to the page.
const store = new Store({
  dir: join(homedir(), ".local", "share", "carlos"),
  cache: join(homedir(), ".cache", "carlos", "catalogue.json"),
  emitInstalled: (apps) => app.emit("installed", apps),
  clearSiteData: (origin) => app.clearSiteData(origin),
});

// The development environment's agent: over cloud-hypervisor's vsock in a VM, or its own socket
// in the container (nixos/devvm.nix).
const security = new Security({ requestsDir: requestsArg });
const terminals = new Terminals({
  vsockPath: "/run/carlos-devvm/vsock",
  unixPath: "/run/carlos-devvm/sock/agent.sock",
  emit: (value) => app.emit("terminal", value),
});

const text = (list: unknown[], i: number): string => {
  const value = list[i];
  return typeof value === "string" ? value : "";
};

const num = (list: unknown[], i: number): number => {
  const value = list[i];
  return typeof value === "number" ? value : 0;
};

const flag = (list: unknown[], i: number): boolean => list[i] === true;

const strings = (list: unknown[], i: number): string[] => {
  const value = list[i];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
};

app.handle("systemInfo", () => {
  const info: SystemInfo = { hostname: hostname(), uptime: uptime(), kernel: release() };
  const value: unknown = info;
  return Promise.resolve(value);
});

app.handle("gpuInfo", () => app.gpuInfo());

app.handle("me", () => Promise.resolve().then(() => me.info()));
app.handle("setMe", (list) => Promise.resolve().then(() => me.setMe(list[0] as MeInput)));

app.handle("places", () => Promise.resolve().then(() => files.places()));
app.handle("listDir", (list) => Promise.resolve().then(() => files.listDir(text(list, 0))));
app.handle("makeDir", (list) => Promise.resolve().then(() => files.makeDir(text(list, 0))));
app.handle("rename", (list) => Promise.resolve().then(() => files.rename(text(list, 0), text(list, 1))));
app.handle("remove", (list) => Promise.resolve().then(() => files.remove(text(list, 0))));
app.handle("storage", () => Promise.resolve().then(() => files.storage()));
const cameraList = (): { current: string; cameras: { id: string; label: string }[] } => {
  const current = camera.current();
  return { current: current !== null ? current.id : "", cameras: camera.list().map((spec) => ({ id: spec.id, label: spec.label })) };
};
app.handle("cameras", () => Promise.resolve(cameraList()));
app.handle("selectCamera", (list) => camera.select(text(list, 0)).then(() => cameraList()));
// A photo at the sensor's full size, saved to Pictures; the viewfinder's last frame comes back
// with its path, small enough for the Camera app's thumbnail.
app.handle("takePhoto", () => {
  const preview = camera.frame;
  return camera.still().then((jpeg) => ({
    path: photos.save(jpeg, camera.current()?.label ?? ""),
    preview: preview !== null ? "data:image/jpeg;base64," + Buffer.from(preview.jpeg).toString("base64") : "",
  }));
});
app.handle("photos", () => Promise.resolve().then(() => photos.photos()));
app.handle("photoThumbs", (list) => photos.photoThumbs(strings(list, 0)));
app.handle("photoView", (list) => photos.photoView(text(list, 0)));
app.handle("deletePhoto", (list) => Promise.resolve().then(() => photos.deletePhoto(text(list, 0))));
app.handle("musicLibrary", () => music.library());
app.handle("musicCovers", (list) => music.covers(strings(list, 0)));

app.handle("network", () => Promise.resolve().then(() => settings.network()));
app.handle("battery", () => Promise.resolve().then(() => battery("/sys/class/power_supply")));
app.handle("modem", () => Promise.resolve().then(() => modem()));
app.handle("messagesAvailable", () => Promise.resolve().then(() => messages.available()));
app.handle("conversations", () => Promise.resolve().then(() => messages.conversations()));
app.handle("conversation", (list) => Promise.resolve().then(() => messages.conversation(text(list, 0))));
app.handle("sendMessage", (list) => Promise.resolve().then(() => messages.send(text(list, 0), text(list, 1))));
app.handle("contacts", () => Promise.resolve(contacts.contacts()));
app.handle("saveContact", (list) => Promise.resolve(contacts.save(list[0])));
app.handle("deleteContact", (list) => Promise.resolve(contacts.delete(text(list, 0))));
app.handle("importContacts", (list) => Promise.resolve(contacts.import(text(list, 0))));
app.handle("calls", () => calls.refresh().then(() => calls.state()));
app.handle("dial", (list) => calls.dial(text(list, 0)));
app.handle("answer", () => calls.answer());
app.handle("hangup", () => calls.hangup());
app.handle("sendTones", (list) => calls.sendTones(text(list, 0)));
app.handle("setCallAudio", (list) => calls.setAudio(flag(list, 0), flag(list, 1)));
app.handle("tasks", () => Promise.resolve().then(() => tasks.state()));
app.handle("addTask", (list) => Promise.resolve().then(() => tasks.addTask(list[0])));
app.handle("addTaskFromText", (list) => Promise.resolve().then(() => tasks.addTaskFromText(text(list, 0), list[1])));
app.handle("updateTask", (list) => Promise.resolve().then(() => tasks.updateTask(text(list, 0), list[1])));
app.handle("toggleTask", (list) => Promise.resolve().then(() => tasks.toggleTask(text(list, 0))));
app.handle("deleteTask", (list) => Promise.resolve().then(() => tasks.deleteTask(text(list, 0))));
app.handle("addProject", (list) => Promise.resolve().then(() => tasks.addProject(list[0])));
app.handle("updateProject", (list) => Promise.resolve().then(() => tasks.updateProject(text(list, 0), list[1])));
app.handle("deleteProject", (list) => Promise.resolve().then(() => tasks.deleteProject(text(list, 0))));
app.handle("addDuty", (list) => Promise.resolve().then(() => tasks.addDuty(list[0])));
app.handle("updateDuty", (list) => Promise.resolve().then(() => tasks.updateDuty(text(list, 0), list[1])));
app.handle("toggleDuty", (list) => Promise.resolve().then(() => tasks.toggleDuty(text(list, 0))));
app.handle("deleteDuty", (list) => Promise.resolve().then(() => tasks.deleteDuty(text(list, 0))));
app.handle("snooze", (list) => Promise.resolve().then(() => tasks.snooze(list[0], list[1], num(list, 2))));
app.handle("storeCatalogue", (list) => store.catalogue(flag(list, 0)));
app.handle("installedApps", () => Promise.resolve(store.list()));
app.handle("installApp", (list) => Promise.resolve(store.installApp(list[0], list[1])));
app.handle("updateInstalled", (list) => Promise.resolve(store.updateInstalled(text(list, 0), list[1])));
app.handle("uninstallApp", (list) => Promise.resolve(store.uninstallApp(text(list, 0))));
app.handle("inspectSite", (list) => store.inspectSite(text(list, 0)));
app.handle("setScreen", (list) => Promise.resolve().then(() => setScreen(flag(list, 0))));
app.handle("leaveSession", () => Promise.resolve().then(() => leaveSession()));
app.handle("restart", () => restart());
app.handle("powerOff", () => powerOff());
app.handle("pinRequired", () => Promise.resolve().then(() => auth.pinRequired()));
app.handle("unlock", (list) => Promise.resolve().then(() => auth.unlock(text(list, 0))));
app.handle("brightness", () => Promise.resolve().then(() => devices.brightness()));
app.handle("setBrightness", (list) => Promise.resolve().then(() => devices.setBrightness(num(list, 0))));
app.handle("volume", () => Promise.resolve().then(() => devices.volume()));
app.handle("setVolume", (list) => Promise.resolve().then(() => devices.setVolume(num(list, 0))));
app.handle("setMuted", (list) => Promise.resolve().then(() => devices.setMuted(flag(list, 0))));
app.handle("wifi", () => devices.wifi());
app.handle("setWifi", (list) => devices.setWifi(flag(list, 0)));
app.handle("wifiNetworks", () => network.wifiNetworks());
app.handle("joinWifi", (list) => network.joinWifi(text(list, 0), text(list, 1)));
app.handle("mobileData", () => network.mobileData());
app.handle("setMobileData", (list) => network.setMobileData(flag(list, 0)));
app.handle("airplane", () => network.airplane());
app.handle("setAirplane", (list) => network.setAirplane(flag(list, 0)));
app.handle("display", () => Promise.resolve().then(() => settings.display()));
app.handle("setScale", (list) => Promise.resolve().then(() => settings.setScale(text(list, 0), num(list, 1))));
app.handle("setMode", (list) => Promise.resolve().then(() => settings.setMode(text(list, 0), num(list, 1), num(list, 2))));
app.handle("privacy", () => Promise.resolve().then(() => settings.privacy()));
app.handle("setBlocking", (list) => Promise.resolve().then(() => settings.setBlocking(flag(list, 0))));
app.handle("screenSettings", () => Promise.resolve().then(() => settings.screenSettings()));
app.handle("setScreenOffSeconds", (list) => Promise.resolve().then(() => settings.setScreenOffSeconds(num(list, 0))));
app.handle("setLockOn", (list) => Promise.resolve().then(() => settings.setLockOn(text(list, 0))));
app.handle("updates", () => Promise.resolve().then(() => settings.updates()));
app.handle("checkUpdates", () => Promise.resolve().then(() => settings.checkUpdates()));
app.handle("installUpdate", () => Promise.resolve().then(() => settings.installUpdate()));
app.handle("restart", () => Promise.resolve().then(() => settings.restart()));
app.handle("about", () => Promise.resolve().then(() => settings.about()));
app.handle("terminalStatus", () => Promise.resolve().then(() => terminals.status()));
app.handle("terminalOpen", (list) => terminals.open(num(list, 0), num(list, 1)));
app.handle("terminalWrite", (list) => Promise.resolve().then(() => terminals.write(text(list, 0), text(list, 1))));
app.handle("terminalResize", (list) => Promise.resolve().then(() => terminals.resize(text(list, 0), num(list, 1), num(list, 2))));
app.handle("terminalClose", (list) => Promise.resolve().then(() => terminals.close(text(list, 0))));
app.handle("security", () => Promise.resolve().then(() => security.status()));
app.handle("setPin", (list) => Promise.resolve().then(() => security.setPin(text(list, 0), text(list, 1))));
app.handle("createRecoveryKey", (list) => Promise.resolve().then(() => security.createRecoveryKey(text(list, 0))));
app.handle("takeRecoveryKey", () => Promise.resolve().then(() => security.takeRecoveryKey()));
app.handle("powerwash", () => Promise.resolve().then(() => security.powerwash()));

app.on("shown", (value) => {
  if (typeof value === "string") process.stderr.write("carlos-shell: shown " + value + "\n");
});

// The journal wants one GPU line, however many times the page reconnects.
let gpuReported = false;
app.onConnect = () => {
  process.stderr.write("carlos-shell: page ready\n");
  if (!gpuReported) {
    gpuReported = true;
    app.gpuInfo().then(
      (gpu) => process.stderr.write("carlos-shell: gpu " + gpu.renderer + " (" + (gpu.hardware ? "hardware" : "software") + ")\n"),
      (error: Error) => process.stderr.write("carlos-shell: gpu unknown: " + error.message + "\n"),
    );
  }
  // Addresses to open at start, separated by spaces (a debug image's drop-in, the comparison).
  const open = process.env.CARLOS_OPEN;
  if (typeof open === "string") for (const url of open.split(" ")) if (url.length > 0) app.emit("open", url);
};

// Stopped (systemd sends SIGTERM): close Chromium first. The session's processes live in a logind
// scope that outlives the service, so a Chromium left running would answer the next start's launch
// ("Opening in existing browser session") and keep the shell's port.
let stopping = false;
const shutdown = (signal: string): void => {
  if (stopping) return;
  stopping = true;
  process.stderr.write("carlos-shell: " + signal + ", closing Chromium\n");
  app.quit();
  const child = app.child;
  const deadline = Date.now() + 5000;
  const wait = (): void => {
    const gone = child === null || child.exitCode !== null;
    if (gone || Date.now() > deadline) {
      if (!gone && child !== null) child.kill("SIGKILL");
      process.exit(0);
      return;
    }
    setTimeout(wait, 100);
  };
  wait();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
// The power key's hold, sent by the session's power-key script; the page opens the power sheet.
process.on("SIGUSR1", () => app.emit("powerHold", true));

watchScreen((on) => app.emit("screen", on));

tasks.start();

app.start();
