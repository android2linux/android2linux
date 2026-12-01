# The Mac that builds the OS: Nix with flakes and a NixOS VM that builds aarch64-linux.
{ lib, ... }:
{
  nixpkgs.hostPlatform = "aarch64-darwin";
  # The macOS user who runs the builder: set this to your own when you use this configuration.
  system.primaryUser = "alanleal";
  system.stateVersion = 6;

  nix.settings.experimental-features = [ "nix-command" "flakes" ];

  # A small NixOS VM, started on demand, that takes the builds macOS cannot run.
  # A config of its own means the builder builds its own image, so the first switch
  # must run with the stock one (whose image the binary cache has).
  nix.linux-builder = {
    enable = true;
    ephemeral = true;
    maxJobs = 4;
    config.virtualisation = {
      cores = lib.mkForce 4;
      memorySize = lib.mkForce (6 * 1024);
      darwin-builder.diskSize = lib.mkForce (60 * 1024);
    };
  };
}
