# The disk, made by systemd-repart: an EFI system partition whose one file is the unified kernel
# image (kernel, initrd and command line) the firmware boots, and a root partition holding the
# system. No bootloader and no installer for one: an image is replaced whole, never switched.
{ config, lib, pkgs, modulesPath, ... }:
let
  efiArch = pkgs.stdenv.hostPlatform.efiArch;
in
{
  imports = [ (modulesPath + "/image/repart.nix") ];

  boot.loader.grub.enable = false;
  # The EFI partition is never mounted: systemd would automount it at /boot (and every
  # sandboxed service touches /boot), and its random seed has no bootloader to read it.
  boot.kernelParams = [ "systemd.gpt_auto=0" ];
  systemd.suppressedSystemUnits = [ "systemd-boot-random-seed.service" ];
  fileSystems."/" = {
    device = "/dev/disk/by-label/nixos";
    fsType = "ext4";
  };

  image.repart = {
    name = "carlos";
    partitions = {
      "10-esp" = {
        contents."/EFI/BOOT/BOOT${lib.toUpper efiArch}.EFI".source =
          "${config.system.build.uki}/${config.system.boot.loader.ukiFile}";
        repartConfig = {
          Type = "esp";
          Format = "vfat";
          SizeMinBytes = "96M";
        };
      };
      "20-root" = {
        storePaths = [ config.system.build.toplevel ];
        repartConfig = {
          Type = "root";
          Format = "ext4";
          Label = "nixos";
          SizeMinBytes = "3G";
        };
      };
    };
  };

  # What QEMU and UTM take: the raw disk as a compressed qcow2.
  system.build.qcow2 = pkgs.runCommand "${config.image.repart.name}-qcow2"
    { nativeBuildInputs = [ pkgs.qemu-utils ]; } ''
    mkdir $out
    qemu-img convert -c -f raw -O qcow2 ${config.system.build.image}/${config.image.fileName} $out/carlos.qcow2
  '';
}
