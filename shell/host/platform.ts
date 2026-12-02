import { accessSync, existsSync } from "node:fs";
import { join } from "node:path";

export type InitSystem = "systemd" | "openrc" | "unknown";
export type LogindSystem = "systemd" | "elogind" | "none";
export type NetworkKind = "networkd" | "networkmanager" | "none";
export type AudioKind = "pipewire" | "pulseaudio" | "none";

export interface PlatformOptions {
  path?: string;
  exists?: (path: string) => boolean;
  requestsDir: string;
}

const hasTool = (folders: string[], exists: (path: string) => boolean, tool: string): boolean => {
  for (const folder of folders) if (exists(join(folder, tool))) return true;
  return false;
};

export class Platform {
  init: InitSystem;
  logind: LogindSystem;
  network: NetworkKind;
  audio: AudioKind;
  modem: boolean;
  rootRunner: boolean;
  folders: string[];
  exists: (path: string) => boolean;

  constructor(options: PlatformOptions) {
    const exists = options.exists ?? existsSync;
    const pathValue = options.path ?? (process.env.PATH ?? "");
    const folders: string[] = [];
    for (const entry of pathValue.split(":")) if (entry.length > 0) folders.push(entry);
    this.folders = folders;
    this.exists = exists;

    if (exists("/run/systemd/system")) this.init = "systemd";
    else if (exists("/run/openrc") || exists("/sbin/openrc-run")) this.init = "openrc";
    else this.init = "unknown";

    const loginctl = hasTool(folders, exists, "loginctl");
    const systemctl = hasTool(folders, exists, "systemctl");
    // elogind keeps its state in /run/systemd and its daemon in /usr/libexec (postmarketOS): without
    // systemd, a loginctl is elogind's.
    const elogind = exists("/run/elogind") || hasTool(folders, exists, "elogind");
    if (this.init === "systemd" && (loginctl || systemctl)) this.logind = "systemd";
    else if (elogind || loginctl) this.logind = "elogind";
    else this.logind = "none";

    if (hasTool(folders, exists, "nmcli") && exists("/run/NetworkManager")) this.network = "networkmanager";
    else if (hasTool(folders, exists, "networkctl") && exists("/run/systemd/netif")) this.network = "networkd";
    else this.network = "none";

    if (hasTool(folders, exists, "wpctl")) this.audio = "pipewire";
    else if (hasTool(folders, exists, "pactl")) this.audio = "pulseaudio";
    else this.audio = "none";

    this.modem = hasTool(folders, exists, "mmcli");

    this.rootRunner = false;
    if (exists(options.requestsDir)) {
      try {
        accessSync(options.requestsDir, 2);
        this.rootRunner = true;
      } catch {
        this.rootRunner = false;
      }
    }
  }

  has(tool: string): boolean {
    return hasTool(this.folders, this.exists, tool);
  }

  describe(): string {
    return (
      "platform: init " +
      this.init +
      ", logind " +
      this.logind +
      ", network " +
      this.network +
      ", audio " +
      this.audio +
      ", modem " +
      (this.modem ? "yes" : "no") +
      ", root runner " +
      (this.rootRunner ? "yes" : "no")
    );
  }
}

export const readPlatform = (options: PlatformOptions): Platform => new Platform(options);
