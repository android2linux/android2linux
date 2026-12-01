# What every image shares: a sealed, minimal NixOS whose session (session.nix: sway) runs the
# shell backend that chromium.nix names.
{ lib, pkgs, modulesPath, ... }:
{
  imports = [
    (modulesPath + "/profiles/minimal.nix")
    (modulesPath + "/profiles/perlless.nix")
    ./session.nix
  ];

  nixpkgs.hostPlatform = "aarch64-linux";
  system.stateVersion = "26.05";
  networking.hostName = "carlos";
  # The owner's zone until Settings offers it: a desktop on UTC stands out to fingerprinters.
  time.timeZone = "America/Sao_Paulo";

  # Nothing the session runs needs an editor, an ssh client or container imports: nano (with
  # libmagic), openssh (no sshd here either), and systemd-importd, whose unit brought gnupg in.
  # Development happens in a VM that has them.
  programs.nano.enable = false;
  programs.ssh.package = pkgs.emptyDirectory;
  systemd.suppressedSystemUnits = [ "systemd-importd.service" ];

  # Sealed: the image is built on the Mac and replaced whole, so it carries no Nix, never
  # switches, and /etc is a read-only image with the users written at build time.
  nix.enable = false;
  system.switch.enable = false;
  system.etc.overlay.mutable = false;
  services.userborn.static = true;
  # Empty, so systemd lays an ID over it each boot (it cannot write a read-only /etc, and a fixed
  # one would give every copy of the image the same identity): the firmware's, the machine's
  # SMBIOS UUID, so it stays the same across boots (a new one each boot left a journal directory
  # and a TPM anchor on the ESP behind every boot); random where the firmware has none.
  environment.etc."machine-id".text = "";
  boot.kernelParams = [ "systemd.machine_id=firmware" ];
  # perlless.nix forbids Perl anywhere; WebKitGTK brings it (Enchant's hspell), so the check
  # would fail. Perl is still out of activation, which is what the profile is for.
  system.forbiddenDependenciesRegexes = lib.mkForce [ ];
  environment.defaultPackages = [ ];
  security.sudo.enable = false;

  networking.useNetworkd = true;
  networking.nftables.enable = true;
  systemd.network.networks."10-wired" = {
    matchConfig.Name = "en*";
    networkConfig.DHCP = "yes";
  };

  # No GPU drivers: the VM's GPU is 2D, so everything draws on the CPU, sway with pixman and the
  # browser without GL. Mesa with LLVM was 790 MiB of the image; real hardware gets one driver.
  hardware.graphics.enable = false;
  # The base fonts: Latin, Greek and Cyrillic (10 MiB) and colour emoji (10 MiB). Other scripts
  # (Noto's full set is 49 MiB, its CJK sans 62 MiB) come as packs installed on demand.
  fonts.packages = with pkgs; [ noto-fonts-lgc-plus noto-fonts-color-emoji ];

  users.users.kiosk = {
    isNormalUser = true;
    uid = 1000;
    extraGroups = [ "video" "input" ];
  };

}
