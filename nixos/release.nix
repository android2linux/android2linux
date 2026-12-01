# A release image, in place of debug.nix: root cannot log in (no password; the default NixOS
# root account is locked) and the initrd has no emergency shell, so the console gives nothing
# without credentials. Recovery is the previous version (boot counting), or a development image.
{ lib, ... }:
{
  users.users.root.hashedPassword = lib.mkForce "!";
  boot.initrd.systemd.emergencyAccess = false;
}
