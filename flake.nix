{
  description = "A minimal NixOS built around a browser, and the Mac that builds it";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";
    nixpkgs-darwin.url = "github:NixOS/nixpkgs/nixpkgs-26.05-darwin";
    nix-darwin = {
      url = "github:nix-darwin/nix-darwin/nix-darwin-26.05";
      inputs.nixpkgs.follows = "nixpkgs-darwin";
    };
  };

  outputs = { self, nixpkgs, nix-darwin, ... }:
    let
      # A development image for QEMU and UTM: the shared base, its disk, the VM's kernel, the
      # engine, and the debug console.
      vm = engine: nixpkgs.lib.nixosSystem {
        modules = [ ./nixos/base.nix ./nixos/image.nix ./nixos/kernel.nix ./nixos/vm-display.nix engine ./nixos/debug.nix ];
      };
      sealed = extra: nixpkgs.lib.nixosSystem {
        modules = [ ./nixos/base.nix ./nixos/seal.nix ./nixos/kernel.nix ./nixos/vm-display.nix ./nixos/chromium.nix ./nixos/debug.nix ] ++ extra;
      };
    in
    {
      # The workshop: the Mac, with a Linux builder for the images.
      darwinConfigurations.workshop = nix-darwin.lib.darwinSystem {
        modules = [ ./darwin/workshop.nix ];
      };

      nixosConfigurations = {
        vm-chromium = vm ./nixos/chromium.nix;
        # The sealed disk (seal.nix in place of image.nix), still with the debug console.
        vm-sealed = sealed [ ];
        # The same, one version newer: what an update to it looks like (scripts/update-check).
        vm-sealed-next = sealed [ { system.image.version = "20261121"; } ];
        # The same with GPU rendering, for UTM's 3D device (virtio-gpu-gl).
        vm-sealed-gpu = sealed [ ./nixos/gpu.nix ];
        # A release: the sealed image without nixos/debug.nix (no root login, no emergency shell,
        # no development tools).
        vm-release = nixpkgs.lib.nixosSystem {
          modules = [ ./nixos/base.nix ./nixos/seal.nix ./nixos/kernel.nix ./nixos/vm-display.nix ./nixos/chromium.nix ./nixos/release.nix ];
        };
      };

      # nix build .#vm-chromium -o result-vm-chromium: the disk as a qcow2 for QEMU and UTM.
      packages.aarch64-linux = {
        vm-chromium = self.nixosConfigurations.vm-chromium.config.system.build.qcow2;
        vm-sealed = self.nixosConfigurations.vm-sealed.config.system.build.qcow2;
        vm-sealed-next = self.nixosConfigurations.vm-sealed-next.config.system.build.qcow2;
        vm-sealed-gpu = self.nixosConfigurations.vm-sealed-gpu.config.system.build.qcow2;
        vm-release = self.nixosConfigurations.vm-release.config.system.build.qcow2;
      };
      # The same images named from the Mac, which hands their builds to the Linux builder.
      packages.aarch64-darwin = self.packages.aarch64-linux;
    };
}
