{
  description = "The Mac that builds carlOS";

  inputs = {
    nixpkgs-darwin.url = "github:NixOS/nixpkgs/nixpkgs-26.05-darwin";
    nix-darwin = {
      url = "github:nix-darwin/nix-darwin/nix-darwin-26.05";
      inputs.nixpkgs.follows = "nixpkgs-darwin";
    };
  };

  outputs = { self, nix-darwin, ... }:
    {
      # The workshop: the Mac, whose Alpine VM builds carlOS's packages and phone images
      # (scripts/pmb-vm). The Mac needs no Linux builder.
      darwinConfigurations.workshop = nix-darwin.lib.darwinSystem {
        modules = [ ./darwin/workshop.nix ];
      };
    };
}
