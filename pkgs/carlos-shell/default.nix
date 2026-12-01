# The shell backend and its page as shell/build-image.sh staged them on the Mac, where scriptc
# cross-compiles: bin/carlos-shell (a static aarch64 executable), share/carlos-shell/web (the page) and
# share/carlos-shell/light (the light files the page loads).
{ lib, runCommand }:

let
  staged = ../../shell/dist/image;
in
assert lib.assertMsg (builtins.pathExists staged) "shell/dist/image is missing: run shell/build-image.sh (scripts/builder does)";
runCommand "carlos-shell" { } ''
  cp -R ${staged} $out
''
