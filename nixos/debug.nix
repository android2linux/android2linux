# Development only, never in a real image: root logs in on the second console
# (Ctrl+Alt+F2) with no password, to look around while the image takes shape.
{ pkgs, ... }:
{
  users.users.root.hashedPassword = "";
  # And the initrd's emergency shell, when the root does not come up.
  boot.initrd.systemd.emergencyAccess = true;
  services.getty.helpLine = "Development image: root has no password.";
  # eglinfo and es2_info: what the GPU driver offers (OpenGL ES versions, extensions).
  # tpm2-tools: the TPM's counters (tpm2_getcap properties-variable), for the data partition's key.
  environment.systemPackages = [ pkgs.strace pkgs.mesa-demos pkgs.vulkan-tools pkgs.tpm2-tools ];
  # The development image opens a real site at startup, for the boot check.
  carlos.session.environment.CARLOS_OPEN = "https://example.com";
}
