{ lib, stdenv }:

stdenv.mkDerivation {
  pname = "carlos-devvm-agent";
  version = "0.1.0";
  src = ./.;

  buildPhase = ''
    runHook preBuild
    $CC -O2 -Wall -Wextra -o carlos-devvm-agent agent.c ${lib.optionalString (!stdenv.hostPlatform.isMusl) "-lutil"}
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    install -Dm755 carlos-devvm-agent $out/bin/carlos-devvm-agent
    runHook postInstall
  '';
}
