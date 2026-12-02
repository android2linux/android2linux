/**
 * @file Every service the backend offers, composed in one place. The backend constructs the
 * modules; this only lists their services so a missing or duplicated method is found before the
 * page can connect.
 */
import type { ChromiumApp } from "./src/app.ts";
import { shellService } from "./src/app.ts";
import type { Files } from "./src/files.ts";
import { filesService } from "./src/files.ts";
import type { Photos } from "./src/photos.ts";
import { photosService } from "./src/photos.ts";
import type { Music } from "./src/music.ts";
import { musicService } from "./src/music.ts";
import type { Camera } from "./src/camera.ts";
import { cameraService } from "./src/camera.ts";
import type { Me } from "./src/me.ts";
import { meService } from "./src/me.ts";
import type { Auth } from "./src/auth.ts";
import { authService } from "./src/auth.ts";
import type { Messages } from "./src/messages.ts";
import { messagesService } from "./src/messages.ts";
import type { Contacts } from "./src/contacts.ts";
import { contactsService } from "./src/contacts.ts";
import type { Calls } from "./src/calls.ts";
import { callsService } from "./src/calls.ts";
import type { ModemOptions } from "./src/modem.ts";
import { modemService } from "./src/modem.ts";
import type { Tasks } from "./src/tasks.ts";
import { tasksService } from "./src/tasks.ts";
import type { Devices } from "./src/devices.ts";
import { devicesService } from "./src/devices.ts";
import type { Network } from "./src/network.ts";
import { networkService } from "./src/network.ts";
import type { SessionOptions } from "./src/session.ts";
import { sessionService } from "./src/session.ts";
import { powerService } from "./src/power.ts";
import type { Settings } from "./src/settings.ts";
import { settingsService } from "./src/settings.ts";
import type { Security } from "./src/security.ts";
import { securityService } from "./src/security.ts";
import type { Store } from "./src/store.ts";
import { storeService } from "./src/store.ts";
import type { Terminals } from "./src/terminal.ts";
import { terminalService } from "./src/terminal.ts";
import type { Service } from "./host/service.ts";

/** Everything the backend constructs, named so this file does no construction. */
export interface Parts {
  app: ChromiumApp;
  files: Files;
  photos: Photos;
  music: Music;
  camera: Camera;
  me: Me;
  auth: Auth;
  messages: Messages;
  contacts: Contacts;
  calls: Calls;
  tasks: Tasks;
  devices: Devices;
  network: Network;
  settings: Settings;
  security: Security;
  store: Store;
  terminals: Terminals;
  /** The folder /sys/class/power_supply is read under. */
  powerRoot: string;
  session: SessionOptions;
  modem: ModemOptions;
}

export const composeServices = (parts: Parts): Service[] => [
  shellService(parts.app),
  filesService(parts.files),
  photosService(parts.photos),
  musicService(parts.music),
  cameraService(parts.camera, parts.photos),
  meService(parts.me),
  authService(parts.auth),
  messagesService(parts.messages),
  contactsService(parts.contacts),
  callsService(parts.calls),
  modemService(parts.modem),
  tasksService(parts.tasks),
  devicesService(parts.devices),
  networkService(parts.network),
  sessionService(parts.session),
  powerService(parts.powerRoot),
  settingsService(parts.settings),
  securityService(parts.security),
  storeService(parts.store),
  terminalService(parts.terminals),
];
