# The sealed disk, in place of image.nix: the store on an EROFS partition under dm-verity, its
# root hash in the unified kernel image (a byte out of place fails to read), a tmpfs root,
# /etc the read-only image it already is, and /var on a partition the first boot makes, encrypted
# (data.nix). The firmware boots the UKI straight from the EFI partition, as in image.nix.
{ config, lib, pkgs, modulesPath, ... }:
let
  efiArch = pkgs.stdenv.hostPlatform.efiArch;
  version = config.system.image.version;
  # Where updates come from: the Mac, from a VM on QEMU's user network, until an update server
  # exists (scripts/publish and scripts/serve-updates).
  updateUrl = "http://10.0.2.2:8000/";
in
{
  imports = [
    (modulesPath + "/image/repart.nix")
    (modulesPath + "/image/repart-verity-store.nix")
    ./updates.nix
    ./data.nix
  ];

  boot.loader.grub.enable = false;
  systemd.suppressedSystemUnits = [ "systemd-boot-random-seed.service" ];

  # The version names the UKI, labels the partitions and counts sysupdate's instances.
  system.image.id = "carlos";
  system.image.version = lib.mkDefault "20261120";

  # Updates: sysupdate fetches a newer version's UKI, store and verity partition (SHA256SUMS
  # beside them) into the ESP and the empty slots; the next boot's loader takes the newest
  # UKI, whose root hash picks the store that matches it. The running version is protected.
  systemd.sysupdate = {
    enable = true;
    reboot.enable = false;
    transfers = {
      "10-uki" = {
        Transfer = { ProtectVersion = "%A"; Verify = "no"; };
        Source = {
          Type = "url-file";
          Path = updateUrl;
          MatchPattern = [ "os_@v+@l-@d.efi" "os_@v+@l.efi" "os_@v.efi" ];
        };
        Target = {
          Type = "regular-file";
          Path = "/EFI/Linux";
          PathRelativeTo = "esp";
          MatchPattern = [ "os_@v+@l-@d.efi" "os_@v+@l.efi" "os_@v.efi" ];
          Mode = "0444";
          TriesLeft = 3;
          TriesDone = 0;
          InstancesMax = 2;
        };
      };
      "20-store-verity" = {
        Transfer = { ProtectVersion = "%A"; Verify = "no"; };
        # @u: the partition UUID the initrd looks for (half of the UKI's root hash), carried in
        # the file's name and set on the partition sysupdate writes.
        Source = { Type = "url-file"; Path = updateUrl; MatchPattern = "os_@v_@u.store-verity.raw"; };
        Target = {
          Type = "partition";
          Path = "auto";
          MatchPattern = "store-verity_@v";
          MatchPartitionType = "usr-verity";
          ReadOnly = "yes";
          InstancesMax = 2;
        };
      };
      "30-store" = {
        Transfer = { ProtectVersion = "%A"; Verify = "no"; };
        Source = { Type = "url-file"; Path = updateUrl; MatchPattern = "os_@v_@u.store.raw"; };
        Target = {
          Type = "partition";
          Path = "auto";
          MatchPattern = "store_@v";
          MatchPartitionType = "usr";
          ReadOnly = "yes";
          InstancesMax = 2;
        };
      };
    };
  };

  # Boot counting: a boot whose session came up is marked good (the loader stops counting);
  # one whose session failed is not, and after three such boots the loader takes the
  # previous UKI. Only while the loader counts (it names the counted file in an EFI variable):
  # once a UKI is marked good it boots without a counter, and there is nothing to mark.
  systemd.services.systemd-bless-boot = {
    wantedBy = [ "multi-user.target" ];
    unitConfig.ConditionPathExists = "/sys/firmware/efi/efivars/LoaderBootCountPath-4a67b082-0a4c-41cf-b6c7-440b29bb8c4f";
  };
  systemd.targets.boot-complete = {
    requires = [ "carlos-session.service" ];
    after = [ "carlos-session.service" ];
  };

  # The ESP, for the boot-counting step that marks a booted version good; never mounted by
  # the GPT generator (masked below), only here, on demand.
  fileSystems."/efi" = {
    device = "/dev/disk/by-partlabel/esp";
    fsType = "vfat";
    options = [ "noauto" "x-systemd.automount" "umask=0077" ];
  };
  # The GPT generator still mounts the ESP at /boot (NoAuto below notwithstanding), and that
  # automount failed every service that namespaces /boot: its units are masked.
  systemd.units."boot.mount".enable = false;
  systemd.units."boot.automount".enable = false;

  # Nothing is kept on the root between boots; what must persist lives under /var.
  fileSystems."/" = {
    fsType = "tmpfs";
    options = [ "mode=0755" ];
  };

  image.repart = {
    name = "carlos-sealed";
    # The store and verity partitions also as files of their own: what an update ships.
    split = true;
    # repart formats EROFS with the image's sector size, 512 bytes: the kernel mounts such a
    # filesystem, but libblkid does not name it, and udev then never marks the verity device
    # ready. 4 KiB blocks, as the /etc image has.
    mkfsOptions.erofs = [ "-b4096" ];
    verityStore = {
      enable = true;
      # systemd-boot (below) picks the newest UKI under /EFI/Linux; "+3" starts boot counting:
      # three tries before the loader falls back to the previous version.
      ukiPath = "/EFI/Linux/carlos_${config.system.image.version}+3.efi";
      partitionIds = {
        esp = "10-esp";
        store-verity = "15-store-verity";
        store = "20-store";
      };
    };
    partitions = {
      # systemd-boot as the firmware's default file (a static file, no installer), no menu; the
      # module puts the UKI in. Two UKIs fit.
      "10-esp" = {
        contents = {
          "/EFI/BOOT/BOOT${lib.toUpper efiArch}.EFI".source =
            "${config.systemd.package}/lib/systemd/boot/efi/systemd-boot${efiArch}.efi";
          # Secure Boot: in Setup Mode (a new VM's firmware), systemd-boot enrolls carlOS's keys
          # (keys/, made by scripts/make-keys) and restarts; from then on the firmware starts
          # only what they signed (scripts/sign-image signs systemd-boot and the UKI after the
          # build). Only the set named "auto" is enrolled by itself. "force", with no warning
          # first: these images are for VMs ("if-safe" cannot tell an arm64 VM and
          # leaves it to a menu); a real machine's image enrolls by hand, as its firmware's own
          # option ROMs need Microsoft's keys beside ours.
          "/loader/loader.conf".source = pkgs.writeText "loader.conf" "timeout 0\nsecure-boot-enroll force\nsecure-boot-enroll-timeout-sec hidden\n";
          "/loader/keys/auto/PK.auth".source = ../keys/PK.auth;
          "/loader/keys/auto/KEK.auth".source = ../keys/KEK.auth;
          "/loader/keys/auto/db.auth".source = ../keys/db.auth;
        };
        repartConfig = {
          Type = "esp";
          Format = "vfat";
          Label = "esp";
          SizeMinBytes = "128M";
          NoAuto = true;
          SplitName = "-";
        };
      };
      # 4 KiB verity blocks: repart's default is the image's 512-byte sector, which laid the
      # data area out 3 sectors short of the EROFS image's last 4 KiB block, so neither blkid
      # nor the kernel would take the mapped device for a filesystem.
      "15-store-verity".repartConfig = {
        VerityDataBlockSizeBytes = 4096;
        VerityHashBlockSizeBytes = 4096;
        Label = "store-verity_${version}";
        SizeMinBytes = "32M";
        SplitName = "store-verity";
      };
      "20-store".repartConfig = {
        Label = "store_${version}";
        SizeMinBytes = "2560M";
        SplitName = "store";
      };
      # The second slots, empty until the first update fills them: sysupdate writes a new
      # version there, and the UKI's root hash picks the store that matches it at boot.
      "16-store-verity-b".repartConfig = {
        Type = "usr-verity";
        Label = "_empty";
        SizeMinBytes = "32M";
        SizeMaxBytes = "32M";
        SplitName = "-";
      };
      "21-store-b".repartConfig = {
        Type = "usr";
        Label = "_empty";
        SizeMinBytes = "2560M";
        SizeMaxBytes = "2560M";
        SplitName = "-";
      };
    };
  };

  # What scripts/sign-image needs on the builder, from this system's own systemd: the stub it
  # rebuilds the UKI on, systemd-boot to sign, and the tools (ukify and systemd-measure, sbsign,
  # mtools for the ESP inside the disk, qemu-img).
  system.build.signInputs = pkgs.runCommand "carlos-sign-inputs" { } ''
    mkdir $out
    ln -s ${config.systemd.package}/lib/systemd/boot/efi/linux${efiArch}.efi.stub $out/stub
    ln -s ${config.systemd.package}/lib/systemd/boot/efi/systemd-boot${efiArch}.efi $out/systemd-boot
    ln -s ${pkgs.buildEnv {
      name = "carlos-sign-tools";
      paths = with pkgs; [ systemdUkify sbsigntool mtools qemu-utils jq util-linux binutils coreutils ];
    }} $out/tools
  '';

  # What QEMU and UTM take: the raw disk as a compressed qcow2; beside it what an update
  # publishes (scripts/publish): this version's UKI, store and verity partition.
  system.build.qcow2 = pkgs.runCommand "${config.image.repart.name}-qcow2"
    { nativeBuildInputs = [ pkgs.qemu-utils pkgs.jq ]; } ''
    mkdir $out
    qemu-img convert -c -f raw -O qcow2 ${config.system.build.image}/${config.image.fileName} $out/carlos.qcow2
    # Room for the data partition to grow into at its first boot (qcow2 stores only what is written).
    qemu-img resize -q $out/carlos.qcow2 32G
    image=${config.system.build.image}
    uuid() { jq -r ".[] | select(.label == \"$1\") | .uuid" $image/repart-output.json; }
    store=$(uuid store_${version}); verity=$(uuid store-verity_${version})
    [ -n "$store" ] && [ -n "$verity" ] || { echo "no partition UUIDs in repart-output.json"; exit 1; }
    cp $image/*.store.raw $out/carlos_${version}_$store.store.raw
    cp $image/*.store-verity.raw $out/carlos_${version}_$verity.store-verity.raw
    cp ${config.system.build.uki}/${config.system.boot.loader.ukiFile} $out/carlos_${version}.efi
  '';
}
