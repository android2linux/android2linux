# The root side of Settings' Updates page: the backend runs as kiosk, so it leaves `check`,
# `install` or `restart` in /var/lib/carlos/requests and this path unit runs the one that
# appears. systemd-sysupdate reports the outcome in /run/carlos/update.json, which the
# backend reads (the request itself answers at once, with "checking" or "installing").
# Other modules answer their own requests through `carlos.requests` (data.nix: the PIN, the
# recovery key, Powerwash).
{ config, lib, pkgs, ... }:
let
  sysupdate = "${config.systemd.package}/lib/systemd/systemd-sysupdate";
  systemctl = "${config.systemd.package}/bin/systemctl";
  jq = "${pkgs.jq}/bin/jq";
  state = "/run/carlos/update.json";
  writeState = pkgs.writeShellScript "carlos-write-update-state" ''
    set -eu
    newState=$1
    available=$2
    message=$3
    mkdir -p /run/carlos
    tmp=${state}.tmp.$$
    ${jq} -n \
      --arg state "$newState" \
      --arg available "$available" \
      --arg message "$message" \
      --argjson checked "$(${pkgs.coreutils}/bin/date +%s%3N)" \
      '{state: $state, available: $available, checked: $checked, message: $message}' > "$tmp"
    chmod 0644 "$tmp"
    mv -f "$tmp" ${state}
  '';
  runner = pkgs.writeShellScript "carlos-requests" ''
    set -u
    export PATH=${pkgs.coreutils}/bin:${pkgs.gnused}/bin:$PATH
    for request in /var/lib/carlos/requests/*; do
      [ -e "$request" ] || continue
      action=$(basename "$request")
      # What the request carries (a PIN, say) is read before it goes, as root only can.
      content=$(cat -- "$request" 2>/dev/null || true)
      # Everything goes, files or not: a leftover would keep the path unit firing.
      rm -rf -- "$request"
      case "$action" in
${lib.concatStrings (lib.mapAttrsToList (name: handler: ''
        ${name})
          printf '%s' "$content" | ${handler}
          ;;
'') config.carlos.requests)}        check)
          output=$(${sysupdate} check-new 2>&1)
          status=$?
          if [ "$status" -eq 0 ]; then
            available=$(printf '%s\n' "$output" | sed -n '1p' | tr -d '[:space:]')
            ${writeState} idle "$available" ""
          elif [ "$status" -eq 1 ]; then
            ${writeState} idle "" ""
          else
            ${writeState} error "" "$output"
          fi
          ;;
        install)
          target=$(${sysupdate} check-new 2>/dev/null | sed -n '1p' | tr -d '[:space:]')
          ${writeState} installing "$target" ""
          output=$(${sysupdate} update 2>&1)
          status=$?
          if [ "$status" -eq 0 ]; then
            ${writeState} installed "$target" ""
          else
            ${writeState} error "" "$output"
          fi
          ;;
        restart)
          ${systemctl} reboot
          ;;
      esac
    done
  '';
in
{
  # Requests other modules answer: the action's name, and a script given the request's content
  # on its standard input.
  options.carlos.requests = lib.mkOption {
    type = lib.types.attrsOf lib.types.path;
    default = { };
  };

  config = {
    # The request directory itself is made in chromium.nix, beside the other /var/lib/carlos
    # directories (owned by kiosk, its backend writes there); this state directory is root's.
    systemd.tmpfiles.rules = [ "d /run/carlos 0755 root root -" ];

    # sysupdate's D-Bus daemon: the runner above calls systemd-sysupdate itself, and the daemon's
    # unit is what pulled gnupg (14 MiB) in. Signed updates will bring gnupg back, for the runner.
    systemd.suppressedSystemUnits = [ "systemd-sysupdated.service" "systemd-sysupdated.socket" ];

    systemd.paths.carlos-requests = {
      description = "Watch for the Settings app's update requests";
      wantedBy = [ "multi-user.target" ];
      pathConfig.PathExistsGlob = "/var/lib/carlos/requests/*";
    };

    systemd.services.carlos-requests = {
      description = "Run the Settings app's update requests as root";
      serviceConfig = {
        Type = "oneshot";
        ExecStart = runner;
        # A store download is far larger than systemd's default 90 seconds.
        TimeoutStartSec = "infinity";
      };
    };
  };
}
