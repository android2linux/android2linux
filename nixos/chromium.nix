# The engine and the shell: the session runs the shell backend (pkgs/carlos-shell), which serves the
# shell page, starts Chromium from nixpkgs (built from source there) through
# pkgs/chromium-launch and drives it over the DevTools pipe.
{ lib, pkgs, ... }:
let
  launch = pkgs.callPackage ../pkgs/chromium-launch { };
  shell = pkgs.callPackage ../pkgs/carlos-shell { };
  # The browser itself, without nixpkgs' wrapper: that adds GTK 3 and 4, PipeWire, VA-API,
  # Kerberos and xdg-utils (with them GStreamer, Python and Perl) for a desktop's browser,
  # while this one has no toolkit UI of its own and is driven by the shell.
  # Its files, less what this session never uses: 218 of its 220 interface languages (116 MiB:
  # the shell is the interface, and a language without its file falls back to en-US), and
  # Vulkan's validation layer and mock driver (27 MiB, for debugging Vulkan programs).
  browser = pkgs.runCommand "chromium-carlos-${pkgs.chromium.browser.version}" { } ''
    src=${pkgs.chromium.browser}/libexec/chromium
    mkdir -p $out/libexec/chromium/locales
    for file in $src/*; do
      case "''${file##*/}" in
        locales | libVkLayer_khronos_validation.so | libVkICD_mock_icd.so) ;;
        *) cp -a "$file" $out/libexec/chromium/ ;;
      esac
    done
    cp -a $src/locales/en-US.pak* $src/locales/pt-BR.pak* $out/libexec/chromium/locales/
  '';
  chromium = "${browser}/libexec/chromium/chromium";
  # The one hosts file of nixpkgs' StevenBlack package (the package ships every variant, 70 MiB).
  blocklist = pkgs.runCommand "blocklist-hosts" { } "cp ${pkgs.stevenblack-blocklist}/hosts $out";
  # The backend adds --remote-debugging-pipe, the profile, the first-run switches and the
  # Isolated Web App switches itself. No window at start: the shell's is the one Chromium opens
  # for the installed app, which the backend makes fullscreen.
  flags = [
    "--ozone-platform=wayland"
    "--no-startup-window"
  ];
in
{
  # The development environment the shell's Terminal opens.
  imports = [ ./devvm.nix ];

  carlos.session.command = lib.concatStringsSep " " ([
    "${shell}/bin/carlos-shell"
    "--launcher ${launch}/bin/chromium-launch"
    "--chromium ${chromium}"
    "--user-data-dir /var/lib/carlos/chromium"
    "--home /var/lib/carlos/home"
    "--downloads /var/lib/carlos/home/Downloads"
    # Ads and trackers, by host, from nixpkgs' copy of StevenBlack's list (it updates with the image).
    "--blocklist ${blocklist}"
    "--web ${shell}/share/carlos-shell/web"
    "--light ${shell}/share/carlos-shell/light"
    "--"
  ] ++ flags);
  # The browser's profile (with the persist:web partition: cookies, logins) survives reboots
  # under /var, the writable partition of the sealed image.
  systemd.tmpfiles.rules = [
    "d /var/lib/carlos 0700 kiosk users -"
    "d /var/lib/carlos/chromium 0700 kiosk users -"
    "d /var/lib/carlos/requests 0700 kiosk users -"
    "d /var/lib/carlos/home 0700 kiosk users -"
    "d /var/lib/carlos/home/Downloads 0700 kiosk users -"
    "d /var/lib/carlos/home/Documents 0700 kiosk users -"
    "d /var/lib/carlos/home/Music 0700 kiosk users -"
    "d /var/lib/carlos/home/Pictures 0700 kiosk users -"
  ];

  carlos.session.environment = {
    DBUS_SESSION_BUS_ADDRESS = "unix:path=/run/user/1000/bus";
    # What the wrapper's library path gave that this Chromium still loads: Wayland.
    LD_LIBRARY_PATH = lib.makeLibraryPath [ pkgs.wayland ];
    # Chromium aborts when it cannot name its setuid sandbox helper, even though it then uses
    # the namespace sandbox (the helper is not setuid here); the wrapper set this.
    CHROME_DEVEL_SANDBOX = "${pkgs.chromium.browser.sandbox}/bin/__chromium-suid-sandbox";
  };

  # Managed policies (/etc/chromium/policies/managed): no Google account, sync or telemetry, no
  # suggestions or services that send what is typed or visited, no prefetching.
  programs.chromium = {
    enable = true;
    extraOpts = {
      BrowserSignin = 0;
      SyncDisabled = true;
      MetricsReportingEnabled = false;
      UrlKeyedAnonymizedDataCollectionEnabled = false;
      SearchSuggestEnabled = false;
      AlternateErrorPagesEnabled = false;
      SpellCheckServiceEnabled = false;
      TranslateEnabled = false;
      NetworkPredictionOptions = 2;
      BackgroundModeEnabled = false;
      PasswordManagerEnabled = false;
      AutofillAddressEnabled = false;
      AutofillCreditCardEnabled = false;
      DefaultBrowserSettingEnabled = false;
    };
  };
}
