# The development environment: Alpine, where building and scripting happen, so the base carries
# none of it. The shell's Terminal reaches a login shell in it through carlos-devvm-agent
# (pkgs/devvm-agent), over a Unix socket in /run/carlos-devvm.
#
# Where there is no KVM (the VMs on the Mac, the phone) it is a container: systemd-nspawn (part
# of systemd, already here) with its own 65536 user ids, sharing the host's network. With KVM it
# will be a cloud-hypervisor VM speaking the same protocol over vsock (not written yet).
#
# Alpine's minirootfs is pinned and carried in the image (4 MiB); the first start unpacks it into
# /var/lib/carlos-devvm/root, which is then the user's to change with apk.
{ pkgs, ... }:
let
  version = "3.24.4";
  minirootfs = pkgs.fetchurl {
    url = "https://dl-cdn.alpinelinux.org/alpine/v3.24/releases/aarch64/alpine-minirootfs-${version}-aarch64.tar.gz";
    sha256 = "4b14c18f7e90a063b61462ea1462a5732c154bf6adad594974fe6487cd98a8de";
  };
  root = "/var/lib/carlos-devvm/root";
  # shell/build-image.sh builds the agent (static, musl) beside the backend.
  agent = "${pkgs.callPackage ../pkgs/carlos-shell { }}/bin/carlos-devvm-agent";

  prepare = pkgs.writeShellScript "carlos-devvm-prepare" ''
    set -eu
    if [ ! -e ${root}/etc/os-release ]; then
      rm -rf ${root}.new
      mkdir -p ${root}.new
      ${pkgs.gnutar}/bin/tar -x -z --numeric-owner --warning=no-timestamp -f ${minirootfs} -C ${root}.new
      echo dev > ${root}.new/etc/hostname
      mkdir -p ${root}.new/run/carlos-agent
      mv ${root}.new ${root}
    fi
    mkdir -p /run/carlos-devvm/sock
  '';

  # The agent makes its socket 0660 for the container's root; the session's user reaches it
  # through /run/carlos-devvm, which only the carlos-dev group may enter.
  opened = pkgs.writeShellScript "carlos-devvm-opened" ''
    for _ in $(seq 100); do
      if [ -S /run/carlos-devvm/sock/agent.sock ]; then
        chmod 0666 /run/carlos-devvm/sock/agent.sock
        exit 0
      fi
      sleep 0.1
    done
    echo "the agent's socket did not appear" >&2
    exit 1
  '';
in
{
  users.groups.carlos-dev = { };
  users.users.kiosk.extraGroups = [ "carlos-dev" ];

  systemd.tmpfiles.rules = [
    "d /var/lib/carlos-devvm 0700 root root -"
    "d /run/carlos-devvm 0750 root carlos-dev -"
  ];

  systemd.services.carlos-devvm = {
    description = "carlOS development environment (Alpine)";
    wantedBy = [ "multi-user.target" ];
    after = [ "var.mount" "network.target" ];
    requires = [ "var.mount" ];
    unitConfig.ConditionPathExists = "!/dev/kvm";
    path = [ pkgs.coreutils pkgs.gzip ];
    serviceConfig = {
      Type = "simple";
      ExecStartPre = prepare;
      ExecStart = builtins.concatStringsSep " " [
        "${pkgs.systemd}/bin/systemd-nspawn"
        "--quiet"
        "--keep-unit"
        "--register=no"
        "--directory=${root}"
        "--private-users=pick"
        "--private-users-ownership=auto"
        "--as-pid2"
        "--hostname=dev"
        "--resolv-conf=bind-host"
        "--timezone=bind"
        "--bind-ro=${agent}:/usr/local/sbin/carlos-devvm-agent"
        "--bind=/run/carlos-devvm/sock:/run/carlos-agent:idmap"
        "--setenv=HOME=/root"
        "--chdir=/root"
        "/usr/local/sbin/carlos-devvm-agent --unix /run/carlos-agent/agent.sock --shell /bin/sh"
      ];
      ExecStartPost = opened;
      KillMode = "mixed";
      Restart = "on-failure";
      RestartSec = 5;
    };
  };
}
