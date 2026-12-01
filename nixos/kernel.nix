# The VM's kernel: nixpkgs' Linux source with kernel/vm.config on tinyconfig, every driver built
# in, so there are no modules to ship and none to load.
{ lib, pkgs, ... }:
let
  base = pkgs.linux;

  configfile = pkgs.stdenv.mkDerivation {
    pname = "linux-vm-config";
    inherit (base) version src;
    nativeBuildInputs = with pkgs; [ flex bison perl ];
    dontConfigure = true;
    buildPhase = ''
      make ARCH=arm64 tinyconfig
      scripts/kconfig/merge_config.sh -m .config ${../kernel/vm.config}
      make ARCH=arm64 olddefconfig
      # An option whose dependencies are missing is dropped quietly: fail instead.
      missing=0
      while IFS= read -r line; do
        case "$line" in CONFIG_*=*) grep -qx "$line" .config || { echo "not in .config: $line"; missing=1; } ;; esac
      done < ${../kernel/vm.config}
      [ "$missing" = 0 ]
    '';
    installPhase = "cp .config $out";
  };

  kernel = pkgs.linuxManualConfig {
    inherit (base) src version modDirVersion;
    inherit configfile;
    allowImportFromDerivation = true;
  };
in
{
  boot.kernelPackages = pkgs.linuxPackagesFor kernel;
  # The screen and the serial port; the last one is /dev/console, where boot-check reads.
  boot.kernelParams = [ "earlycon" "console=tty0" "console=ttyAMA0,115200" ];
  boot.initrd.includeDefaultModules = false;
  boot.initrd.availableKernelModules = lib.mkForce [ ];
  boot.initrd.kernelModules = lib.mkForce [ ];
  boot.kernelModules = lib.mkForce [ ];
}
