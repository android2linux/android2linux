# The Mac that builds carlOS: Nix with flakes. The packages and the phone images are built in its
# Alpine VM (scripts/pmb-vm), so it needs no Linux builder.
{ ... }:
{
  nixpkgs.hostPlatform = "aarch64-darwin";
  # The macOS user who runs the build: set this to your own when you use this configuration.
  system.primaryUser = "alanleal";
  system.stateVersion = 6;

  nix.settings.experimental-features = [ "nix-command" "flakes" ];
}
