# The data partition (/var: the home, the browser's profile, the development environment),
# encrypted at rest. The image ships without it: at the first boot, the initrd makes it in the
# disk's free space with systemd-repart, as LUKS2 holding ext4, its key sealed by the TPM, and
# from then on unlocks it with the TPM (and the PIN, once Settings sets one) before /var mounts.
# Nothing is encrypted or decrypted in bulk: dm-crypt does each block as it is read or written,
# and shutting down only drops the key.
#
# The TPM is required: without one the partition cannot be made and the boot stops in the
# initrd. The key is bound to PCR 7 (Secure Boot on, with carlOS's keys) and to PCR 11 through
# signatures by carlOS's key (below), so only this machine booting a UKI we signed gets it.
# Powerwash (Settings, through the root runner) erases the key slots and the partition, and the
# next boot makes a new one.
{ config, pkgs, ... }:
let
  cryptenroll = "${config.systemd.package}/bin/systemd-cryptenroll";
  systemctl = "${config.systemd.package}/bin/systemctl";
  cryptsetup = "${pkgs.cryptsetup}/bin/cryptsetup";
  jq = "${pkgs.jq}/bin/jq";
  part = "/dev/disk/by-partlabel/data";
  stateFile = "/run/carlos/security.json";
  # What the TPM checks before it releases the key: PCR 7, the firmware's Secure Boot state (our
  # keys enrolled, Secure Boot on), and PCR 11, the UKI and the boot phase, against a signature
  # by carlOS's key (scripts/sign-image puts one per phase in each UKI), so the key is released
  # only to a UKI we signed and any later one, without enrolling again after an update.
  pcrs = "7";
  publicKey = "/etc/systemd/tpm2-pcr-public-key.pem";
  policy = "--tpm2-pcrs=${pcrs} --tpm2-public-key=${publicKey} --tpm2-public-key-pcrs=11";

  # What Settings' Security page shows, from the partition's LUKS header: whether it is
  # encrypted, what unlocks it at boot, whether a recovery key exists; and how the last request
  # went. `write STATE MESSAGE`.
  write = pkgs.writeShellScript "carlos-security-state" ''
    set -u
    meta=$(${cryptsetup} luksDump --dump-json-metadata ${part} 2>/dev/null || echo null)
    mkdir -p /run/carlos
    ${jq} -n --argjson meta "$meta" --arg state "$1" --arg message "''${2:-}" '
      ($meta // {tokens: {}}) as $m
      | [$m.tokens[]? | select(.type == "systemd-tpm2")] as $tpm
      | {
          encrypted: ($meta != null),
          unlock: (if ($tpm | map(."tpm2-pin" == true) | any) then "tpm+pin"
                   elif ($tpm | length) > 0 then "tpm" else "none" end),
          recoveryKey: ([$m.tokens[]? | select(.type == "systemd-recovery")] | length > 0),
          state: $state,
          message: $message
        }' > ${stateFile}.tmp
    chmod 0644 ${stateFile}.tmp
    mv -f ${stateFile}.tmp ${stateFile}
  '';

  # The TPM key again, with a PIN or (an empty one) without: enrolled, then the old TPM slot
  # wiped. {"pin": new, "current": the PIN in use, "" when none}.
  setPin = pkgs.writeShellScript "carlos-set-pin" ''
    set -u
    input=$(cat)
    pin=$(printf '%s' "$input" | ${jq} -r '.pin // ""')
    current=$(printf '%s' "$input" | ${jq} -r '.current // ""')
    ${write} working ""
    if [ -n "$pin" ]; then with=yes; else with=no; fi
    if output=$(PIN="$current" NEWPIN="$pin" ${cryptenroll} --unlock-tpm2-device=auto \
        --tpm2-device=auto ${policy} --tpm2-with-pin=$with --wipe-slot=tpm2 ${part} 2>&1); then
      ${write} idle ""
    else
      ${write} error "$output"
    fi
  '';

  # A new recovery key (the old one wiped), left once for the backend in a file only kiosk
  # reads. {"current": the PIN in use, "" when none}.
  recoveryKey = pkgs.writeShellScript "carlos-recovery-key" ''
    set -u
    current=$(${jq} -r '.current // ""')
    ${write} working ""
    if output=$(PIN="$current" ${cryptenroll} --unlock-tpm2-device=auto --recovery-key \
        --wipe-slot=recovery ${part} 2>&1); then
      key=$(printf '%s\n' "$output" | ${pkgs.gnugrep}/bin/grep -oE '[a-z]{8}(-[a-z]{8}){7}' | head -1)
      install -m 0600 -o kiosk /dev/null /run/carlos/recovery-key
      printf '%s\n' "$key" > /run/carlos/recovery-key
      ${write} idle ""
    else
      ${write} error "$output"
    fi
  '';

  # Powerwash: the key slots erased (nothing on the partition can be read again, at once), the
  # partition taken out of the table, and a reboot; the initrd makes a new one.
  powerwash = pkgs.writeShellScript "carlos-powerwash" ''
    set -u
    ${write} working "powerwash"
    device=$(readlink -f ${part})
    name=''${device##*/}
    disk=/dev/$(basename "$(readlink -f "/sys/class/block/$name/..")")
    number=$(cat "/sys/class/block/$name/partition")
    ${cryptsetup} erase --batch-mode "$device"
    ${pkgs.util-linux}/bin/sfdisk --no-reread --no-tell-kernel --delete "$disk" "$number"
    sync
    ${systemctl} reboot
  '';

  # The PIN asked on the screen (pkgs/pin-prompt): systemd's console agent answers only on
  # /dev/console, the serial port in a VM and a bare text line on a real screen.
  pinPrompt = pkgs.callPackage ../pkgs/pin-prompt { };

  definitions = pkgs.writeTextDir "30-data.conf" ''
    [Partition]
    Type=linux-generic
    Label=data
    Format=ext4
    Encrypt=tpm2
    TPM2PCRs=${pcrs}
    TPM2PublicKey=${publicKey}
    TPM2PublicKeyPCRs=11
  '';
in
{
  carlos.requests = {
    security = pkgs.writeShellScript "carlos-security" "exec ${write} idle ''";
    set-pin = setPin;
    recovery-key = recoveryKey;
    inherit powerwash;
  };

  systemd.services.carlos-security-state = {
    description = "Report the data partition's encryption to Settings";
    wantedBy = [ "multi-user.target" ];
    after = [ "var.mount" ];
    path = [ pkgs.coreutils ];
    serviceConfig = {
      Type = "oneshot";
      ExecStart = "${write} idle";
    };
  };

  boot.initrd.systemd.contents."/etc/carlos-repart".source = definitions;
  boot.initrd.systemd.contents.${publicKey}.source = ../keys/tpm2-pcr-public-key.pem;
  environment.etc."systemd/tpm2-pcr-public-key.pem".source = ../keys/tpm2-pcr-public-key.pem;
  # The phases PCR 11 goes through (entering and leaving the initrd, sysinit, ready), as the
  # signatures expect them.
  boot.initrd.systemd.tpm2.pcrphases.enable = true;
  systemd.tpm2.pcrphases.enable = true;
  boot.initrd.systemd.extraBin."mkfs.ext4" = "${pkgs.e2fsprogs}/bin/mkfs.ext4";

  # The disk is the one holding the ESP (vda in a VM, nvme0n1 on a laptop). repart adds only
  # what is missing, so once the partition exists this changes nothing.
  boot.initrd.systemd.services.carlos-make-data = {
    description = "Make the encrypted data partition at the first boot";
    wantedBy = [ "initrd.target" ];
    requires = [ "dev-disk-by\\x2dpartlabel-esp.device" ];
    after = [ "dev-disk-by\\x2dpartlabel-esp.device" "tpm2.target" ];
    # Before the store's verity device too: repart rewrites the partition table, and its
    # partitions going away for a moment failed the store's setup on the first boot.
    before = [ "systemd-veritysetup@usr.service" "systemd-cryptsetup@data.service" ];
    unitConfig.DefaultDependencies = false;
    serviceConfig = {
      Type = "oneshot";
      RemainAfterExit = true;
    };
    script = ''
      esp=$(readlink -f /dev/disk/by-partlabel/esp)
      disk=/dev/$(basename "$(readlink -f "/sys/class/block/''${esp##*/}/..")")
      systemd-repart --dry-run=no --definitions=/etc/carlos-repart "$disk"
    '';
  };

  # The stub leaves PCR 11's signatures in the initrd's /.extra, gone after the switch; /run stays,
  # and systemd-cryptenroll finds them there when the runner enrolls a new key (a PIN).
  boot.initrd.systemd.services.carlos-pcr-signature = {
    description = "Keep the UKI's PCR signatures for the running system";
    wantedBy = [ "initrd.target" ];
    before = [ "initrd-switch-root.target" ];
    unitConfig = {
      DefaultDependencies = false;
      ConditionPathExists = "/.extra/tpm2-pcr-signature.json";
    };
    serviceConfig.Type = "oneshot";
    script = "mkdir -p /run/systemd && cp /.extra/tpm2-pcr-signature.json /run/systemd/";
  };

  boot.initrd.systemd.storePaths = [ pinPrompt ];
  boot.initrd.systemd.services.carlos-pin-prompt = {
    description = "Ask for the data partition's PIN on the screen";
    # sysinit.target pulls it in (cryptsetup-pre.target is passive: wanting it starts nothing).
    wantedBy = [ "sysinit.target" ];
    before = [ "cryptsetup-pre.target" "initrd-switch-root.target" ];
    conflicts = [ "initrd-switch-root.target" ];
    unitConfig.DefaultDependencies = false;
    serviceConfig = {
      ExecStart = "${pinPrompt}/bin/carlos-pin-prompt --verbose --font ${pinPrompt}/share/carlos-pin-prompt/font.psf";
      # The framebuffer and the keyboards come up with udev, possibly after it starts.
      Restart = "on-failure";
      RestartSec = 1;
    };
  };

  boot.initrd.luks.devices.data = {
    device = "/dev/disk/by-partlabel/data";
    crypttabExtraOpts = [ "tpm2-device=auto" ];
  };

  fileSystems."/var" = {
    device = "/dev/mapper/data";
    fsType = "ext4";
    neededForBoot = true;
  };
}
