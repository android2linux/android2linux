# carlos-pin-prompt: the initrd's graphical password agent (prompt.c), plus the
# Terminus PSF2 font it draws with.
{ stdenv, terminus_font }:

stdenv.mkDerivation {
  pname = "carlos-pin-prompt";
  version = "0.1.0";
  src = ./.;

  buildPhase = ''
    runHook preBuild
    $CC -std=c99 -D_GNU_SOURCE -O2 -Wall -Wextra -o carlos-pin-prompt prompt.c
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    install -Dm755 carlos-pin-prompt $out/bin/carlos-pin-prompt
    install -d $out/share/carlos-pin-prompt
    gunzip -c ${terminus_font}/share/consolefonts/ter-v32b.psf.gz \
      > $out/share/carlos-pin-prompt/font.psf
    runHook postInstall
  '';
}
