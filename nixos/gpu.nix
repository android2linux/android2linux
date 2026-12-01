# GPU rendering, for a VM with a 3D device (UTM's QEMU with virtio-gpu-gl: OpenGL through ANGLE
# to Metal) or real hardware: Mesa's drivers, and sway on OpenGL ES instead of pixman. Chromium
# finds the GPU through EGL by itself.
{ lib, pkgs, ... }:
{
  hardware.graphics.enable = lib.mkForce true;
  # Mesa with the drivers this target uses: virgl (the VM's 3D device) and softpipe (software,
  # for a VM without one; it needs no LLVM, unlike llvmpipe). Real hardware gets its own driver.
  hardware.graphics.package =
    (pkgs.mesa.override {
      galliumDrivers = [ "virgl" "softpipe" ];
      # Venus: Vulkan through the VM's virtio-gpu to the host (UTM passes it to Metal). Chromium's
      # ANGLE cannot get OpenGL ES 3.0 out of virgl there, and draws through Vulkan instead.
      vulkanDrivers = [ "virtio" ];
    }).overrideAttrs (old: {
      # nixpkgs switches on, with no option, rusticl (OpenCL) and the CLC compilers it builds
      # for cross builds to borrow (mesa_clc, the asahi and panfrost tools): with llvmpipe gone
      # they are what keeps LLVM (530 MiB) in the image, and Mesa refuses to drop LLVM while
      # any of them is built ("CLC requires LLVM"). Nothing here computes on the GPU.
      mesonFlags = map (flag:
        if flag == "-Dgallium-rusticl=true" then "-Dgallium-rusticl=false"
        else if flag == "-Dinstall-mesa-clc=true" then "-Dinstall-mesa-clc=false"
        else if flag == "-Dinstall-precomp-compiler=true" then "-Dinstall-precomp-compiler=false"
        else if flag == "-Dtools=asahi,panfrost" then "-Dtools=[]"
        else if flag == "-Dintel-rt=enabled" then "-Dintel-rt=disabled"
        else flag) old.mesonFlags
        # nixpkgs leaves meson's llvm option on auto, which finds LLVM and links it into gallium
        # (the draw module) even with no driver that needs it.
        ++ [ "-Dllvm=disabled" ];
      # nixpkgs' Mesa always declares the spirv2dxil and cross_tools outputs, and fills them by
      # moving what the Vulkan drivers and the CLC compilers build; with none built, nothing
      # moves and the outputs must still exist.
      postInstall = (old.postInstall or "") + "\nmkdir -p $spirv2dxil $cross_tools\n"
        # Its overlay and screenshot control scripts are Python: the one thing tying Mesa to a
        # Python interpreter, and nothing here uses them.
        + "rm -f $out/bin/mesa-overlay-control.py $out/bin/mesa-screenshot-control.py\n";
      # Its postFixup patches rusticl's library too; without rusticl there is none.
      postFixup = builtins.replaceStrings [ " $opencl/lib/libRusticlOpenCL.so" ] [ "" ] (old.postFixup or "");
    });
  carlos.session.environment.WLR_RENDERER = "gles2";
  # Chromium loads libvulkan.so.1 by name: the loader joins Wayland on its library path.
  carlos.session.environment.LD_LIBRARY_PATH = lib.mkForce (lib.makeLibraryPath [ pkgs.wayland pkgs.vulkan-loader ]);
}
