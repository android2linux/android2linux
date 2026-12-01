# The graphical session: sway on tty1 as the kiosk user, running carlos.session.command (the shell
# backend, set by chromium.nix). sway places the windows; the backend drives it over its IPC.
# Built without XWayland: nothing here speaks X11.
{ config, lib, pkgs, ... }:
let
  cfg = config.carlos.session;
  # libinput without its Python developer tools (libinput-measure-*, libinput-analyze, ...): they
  # are what kept a Python interpreter (~220 MiB with its modules) in the image, through sway.
  libinput = pkgs.libinput.overrideAttrs (old: {
    postFixup = (old.postFixup or "") + ''
      for tool in $bin/libexec/libinput/*; do
        if head -c 64 "$tool" | grep -q python; then rm -f "$tool"; fi
      done
    '';
  });
  wlroots = pkgs.wlroots_0_20.override { enableXWayland = false; inherit libinput; };
  # sway without its wallpaper helper and image loading: the shell draws the wallpaper, and swaybg
  # with gdk-pixbuf's loaders brought librsvg (16 MiB). sway calls swaybg only for `output bg`,
  # which this session never sets; the stub answers it with nothing.
  swaybgNone = pkgs.runCommand "swaybg-none" { } ''
    mkdir -p $out/bin
    printf '#!/bin/sh\nexit 0\n' > $out/bin/swaybg
    chmod +x $out/bin/swaybg
  '';
  sway = (pkgs.sway-unwrapped.override {
    wlroots_0_20 = wlroots;
    enableXWayland = false;
    inherit libinput;
    swaybg = swaybgNone;
  }).overrideAttrs (old: {
    mesonFlags = old.mesonFlags ++ [ "-Dgdk-pixbuf=disabled" ];
    buildInputs = builtins.filter (p: !(builtins.elem (p.pname or "") [ "gdk-pixbuf" "librsvg" ])) old.buildInputs;
  });
  swayConfig = pkgs.writeText "sway-os.conf" ''
    default_border none
    default_floating_border none
    focus_follows_mouse no
    ${lib.optionalString (cfg.outputMode != null) "output * mode ${cfg.outputMode}"}
    exec ${cfg.command}
  '';
in
{
  options.carlos.session = {
    command = lib.mkOption {
      type = lib.types.str;
      description = "What sway runs once it is up: the shell backend.";
    };
    environment = lib.mkOption {
      type = lib.types.attrsOf lib.types.str;
      default = { };
      description = "Variables for sway and everything it starts.";
    };
    outputMode = lib.mkOption {
      type = lib.types.nullOr lib.types.str;
      default = null;
      example = "1920x1200";
      description = "The screen's mode, when not the one the display prefers (a VM's is small).";
    };
  };

  config = {
    # Mirrors nixpkgs' cage module: the kiosk user's full session on tty1, in place of a getty.
    systemd.services.carlos-session = {
      after = [ "systemd-user-sessions.service" "systemd-logind.service" "getty@tty1.service" ];
      before = [ "graphical.target" ];
      wants = [ "dbus.socket" "systemd-logind.service" ];
      wantedBy = [ "graphical.target" ];
      conflicts = [ "getty@tty1.service" ];
      restartIfChanged = false;
      unitConfig.ConditionPathExists = "/dev/tty1";
      environment = { WLR_RENDERER = "pixman"; } // cfg.environment;
      serviceConfig = {
        ExecStart = "${sway}/bin/sway --config ${swayConfig}";
        User = "kiosk";
        IgnoreSIGPIPE = "no";
        UtmpIdentifier = "%n";
        UtmpMode = "user";
        TTYPath = "/dev/tty1";
        TTYReset = "yes";
        TTYVHangup = "yes";
        TTYVTDisallocate = "yes";
        StandardInput = "tty-fail";
        StandardOutput = "journal";
        StandardError = "journal";
        PAMName = "carlos-session";
      };
    };
    # The PAM session gives the backend the login PATH (the system profile), not the service's:
    # what Settings runs by name must be in the system's packages. iproute2 and systemd are;
    # this sway build (its swaymsg, for Display) is not otherwise.
    environment.systemPackages = [ sway ];
    security.pam.services.carlos-session.startSession = true;
    # The session's processes (the backend, Chromium) live in its logind scope, not in the
    # service: stopping the service ends sway only. With this, logind stops the scope when the
    # session closes, so the backend gets its SIGTERM (and closes Chromium) and nothing is left to
    # answer the next start.
    services.logind.settings.Login.KillUserProcesses = true;
    systemd.defaultUnit = "graphical.target";
  };
}
