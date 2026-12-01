# launch.c: Chromium without capabilities, its DevTools pipe on the launcher's stdin and stdout.
{ stdenv }:

stdenv.mkDerivation {
  pname = "chromium-launch";
  version = "0.1";
  src = ./.;

  buildPhase = ''
    $CC -O2 -Wall launch.c -o chromium-launch
  '';
  installPhase = ''
    install -Dm755 chromium-launch $out/bin/chromium-launch
  '';
}
