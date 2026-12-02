#!/bin/sh
# The shell's session on the phone, run as the phone's user: sway (as the VM's, scaled for the
# phone) running the backend with the phone's paths.
#
#   session.sh [--nested] [PREFIX]
#
# PREFIX holds bin/carlos-shell, bin/chromium-launch and share/carlos-shell (default
# /tmp/carlos-user). --nested runs sway as a window inside the running Phosh, for development;
# without it sway takes the seat (from greetd, later). State goes under ~/.local/share/carlos,
# except in a /tmp PREFIX, where it stays in PREFIX.
# Environment: CARLOS_OPEN and CARLOS_CHROMIUM_FLAGS pass through to the backend.
set -eu
nested=0
[ "${1:-}" = --nested ] && { nested=1; shift; }
prefix=${1:-/tmp/carlos-user}
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}

# Files shows the person's home and downloads land in ~/Downloads; a /tmp test install keeps its
# own throwaway home instead.
case "$prefix" in
  /tmp/*) state=$prefix; home=$prefix/home ;;
  *) state=$HOME/.local/share/carlos; home=$HOME ;;
esac
mkdir -p "$home/Downloads" "$state/data/applications" "$state/data/icons/hicolor"
# Chromium writes a launcher entry (.desktop and icon) for the IWA it installs: keep it in the
# session's state, not in the phone's app grid.
export XDG_DATA_HOME=$state/data

# Extra Chromium flags for one boot (phone/bench: --remote-debugging-port on the loopback), from a
# file the benchmark writes and removes; none normally.
extra=$(cat "$state/chromium-flags" 2>/dev/null || true)

# systemd (postmarketOS's default) or OpenRC with elogind (Alpine's): with a systemd user manager,
# the desktop portal (the camera, file choosers, screen sharing) only runs while
# graphical-session.target is up, which Phosh starts through gnome-session and a bare sway never
# does. A target of the session's own binds it; sway starts it below once its Wayland environment
# exists, and a new session stops the previous one's first. Without one (OpenRC), D-Bus activation
# starts the portal on demand, and PipeWire is started with the session (below).
user_systemd=0
systemctl --user show-environment >/dev/null 2>&1 && user_systemd=1
if [ "$user_systemd" -eq 1 ]; then
  mkdir -p "$XDG_RUNTIME_DIR/systemd/user"
  cat > "$XDG_RUNTIME_DIR/systemd/user/carlos-session.target" <<UNIT
[Unit]
Description=The carlOS session
BindsTo=graphical-session.target
Before=graphical-session.target
Wants=graphical-session-pre.target
After=graphical-session-pre.target
UNIT
  systemctl --user daemon-reload 2>/dev/null || true
  systemctl --user stop carlos-session.target 2>/dev/null || true
  session_start="systemctl --user import-environment WAYLAND_DISPLAY SWAYSOCK XDG_CURRENT_DESKTOP XDG_SESSION_TYPE; dbus-update-activation-environment --systemd WAYLAND_DISPLAY SWAYSOCK XDG_CURRENT_DESKTOP XDG_SESSION_TYPE; systemctl --user start carlos-session.target"
else
  session_start="dbus-update-activation-environment WAYLAND_DISPLAY SWAYSOCK XDG_CURRENT_DESKTOP XDG_SESSION_TYPE"
  [ -x /usr/libexec/pipewire-launcher ] && session_start="$session_start; /usr/libexec/pipewire-launcher"
fi

# The shell's window fitted to the screen, whatever its size (a phone's panel, a PC's window, a
# virtual machine's): floating, the screen's logical width, 25 px taller than it and 25 px above
# its top edge, so Chromium's own title bar on an app window lies above the screen and the page
# fills it (a fullscreen window would show its "exit full screen" notice instead). Run by sway at
# start, it fits again whenever an output changes (a VM's window resized).
fit=$XDG_RUNTIME_DIR/carlos-fit
cat > "$fit" <<'FIT'
#!/bin/sh
fit() {
  set -- $(swaymsg -r -t get_outputs 2>/dev/null | awk '/"rect": \{/ { r = 1 } r && /"width":/ { gsub(/[^0-9]/, "", $2); w = $2 } r && /"height":/ { gsub(/[^0-9]/, "", $2); print w, $2; exit }')
  [ $# -eq 2 ] && [ "$1" -gt 0 ] || return 1
  rule="floating enable, border none, resize set $1 px $(($2 + 25)) px, move absolute position 0 -25"
  swaymsg "for_window [app_id=\"^chrome-\"] $rule" >/dev/null
  swaymsg "[app_id=\"^chrome-\"] $rule" >/dev/null 2>&1
}
# sway may not have its outputs yet when it runs this: try for half a minute.
for _ in $(seq 60); do fit && break; sleep 0.5; done
swaymsg -t subscribe -m '["output"]' 2>/dev/null | while read -r _; do fit; done
FIT
chmod +x "$fit"

config=$XDG_RUNTIME_DIR/carlos-sway.conf
cat > "$config" <<CONF
default_border none
default_floating_border none
# The shell is the screen: its window floats, fitted by carlos-fit (above).
floating_maximum_size -1 x -1
exec $fit
focus_follows_mouse no
# The phone's 1080x2400 panel (DSI-1) as 540x1200 logical pixels: Chromium won't make an installed
# app's window narrower than 500, so the shell gets 540 and zooms its page to the phone's 360
# (shell/app/src/lib/size.js). Any other screen (a PC, a virtual machine) stays at its own size.
output DSI-1 scale 2
exec "$session_start"
# Chromium keeps its own password store (basic): with the graphical session up it could reach GNOME's
# keyring, which asks to be unlocked, and cookies saved under the basic store would no longer read.
# Sites' scrollbars are overlay marks that show only while a page moves (design/GUIDELINES.md,
# Scrolling): a phone draws no scrollbar. Cameras come through PipeWire and the portal (libcamera),
# not the raw V4L2 nodes, which on Qualcomm phones are the camera block's internal pieces.
# One feature per flag: a comma ends a command in sway's config (the backend merges the flags).
exec $prefix/bin/carlos-shell --launcher $prefix/bin/chromium-launch --chromium /usr/lib/chromium/chromium --user-data-dir $state/profile --home $home --downloads $home/Downloads --web $prefix/share/carlos-shell/web --light $prefix/share/carlos-shell/light --windowed -- --ozone-platform=wayland --no-startup-window --password-store=basic --enable-features=OverlayScrollbar --enable-features=WebRtcPipeWireCamera $extra
CONF
# Settings of the system's own for sway, from packages (carlos-phone-screen: a phone's screen in a
# virtual machine); only the files that exist, so sway never reports a missing one.
for extra_conf in /etc/carlos/sway.d/*.conf; do
  [ -f "$extra_conf" ] && echo "include $extra_conf" >> "$config"
done

if [ "$nested" -eq 0 ]; then
  # On the phone's own seat (from the login screen): touch on the panel; the power key turns the
  # screen off and on (below), and the lock screen has the way out of the session. Without Phosh, logind would power the phone off on a short press: the
  # session holds that back (systemd-inhibit below). The shell draws its own keyboard.
  # The power key is sway's: a short press turns the screen off if it shows, else on (the panel's
  # first commit after it was off can fail, so it asks again), and holding it opens the power sheet
  # through the backend. It works whatever the shell's page is doing; the backend follows the
  # screen and the shell locks when it goes dark. Holding it for many seconds still powers the
  # phone off in hardware (the PMIC's own reset), which stays as the way out of a frozen screen.
  power=$XDG_RUNTIME_DIR/carlos-power-key
  cat > "$power" <<'KEY'
#!/bin/sh
down=$XDG_RUNTIME_DIR/carlos-power-down

screen_on() {
  for i in 1 2 3 4 5 6; do
    swaymsg output '*' power on >/dev/null
    sleep 0.4
    swaymsg -r -t get_outputs | grep -q '"power": true' && break
  done
}

case "${1:-}" in
  press)
    # sway's --no-repeat keeps a held key from pressing again; a marker already here means a press
    # is being timed, so a stray repeat must not restart it (it would turn the release into a
    # short press and the screen off under the power card).
    [ -f "$down" ] && exit 0
    token="$$ $(date +%s)"
    printf '%s\n' "$token" > "$down"
    # Detached from sway's exec so the key press returns at once; if the marker still holds this
    # press's token after half a second, it is a hold: wake the screen and tell the shell.
    (
      sleep 0.5
      [ "$(cat "$down" 2>/dev/null)" = "$token" ] || exit 0
      printf 'held\n' > "$down"
      swaymsg -r -t get_outputs | grep -q '"power": true' || screen_on
      # BusyBox's pkill -x compares the whole command path, not the name: match the backend's
      # own command line, which starts with its path (this script's doesn't).
      pkill -USR1 -f '^[^ ]*/carlos-shell( |$)'
    ) </dev/null >/dev/null 2>&1 &
    ;;
  release)
    [ -f "$down" ] || exit 0
    if [ "$(cat "$down" 2>/dev/null)" = "held" ]; then
      rm -f "$down"
    else
      # A short press: the hold did not happen, so do today's toggle.
      rm -f "$down"
      if swaymsg -r -t get_outputs | grep -q '"power": true'; then
        swaymsg output '*' power off >/dev/null
      else
        screen_on
      fi
    fi
    ;;
esac
KEY
  chmod +x "$power"
  cat >> "$config" <<CONF
input type:touch map_to_output DSI-1
bindsym --locked --no-repeat XF86PowerOff exec $power press
bindsym --locked --release XF86PowerOff exec $power release
CONF
  # The session's D-Bus: systemd's user bus when it runs, else one of the session's own.
  bus=""
  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ]; then
    if [ -S "$XDG_RUNTIME_DIR/bus" ]; then export DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus; else bus=dbus-run-session; fi
  fi
  # Sound: postmarketOS's Phosh session starts PulseAudio from its autostart entries; this session
  # has none, so it starts it here (a no-op when it already runs, or when the phone has none).
  if command -v pulseaudio >/dev/null; then pulseaudio --start --log-target=syslog || true; fi
  export XDG_CURRENT_DESKTOP=carlOS XDG_SESSION_TYPE=wayland
  # The power key held back from logind (systemd-inhibit) or elogind (elogind-inhibit), and the
  # session's output, which the login screen gives the console, sent to the journal (journalctl -t
  # carlos-session) or to syslog with OpenRC.
  set -- sway --config "$config"
  for inhibit in systemd-inhibit elogind-inhibit; do
    if command -v "$inhibit" >/dev/null; then
      set -- "$inhibit" --what=handle-power-key --who=carlos --why="the shell handles the power key" "$@"
      break
    fi
  done
  [ -n "$bus" ] && set -- "$bus" -- "$@"
  if command -v systemd-cat >/dev/null; then exec systemd-cat -t carlos-session "$@"; fi
  "$@" 2>&1 | logger -t carlos-session
  exit 0
fi

if [ "$nested" -eq 1 ]; then
  # Inside Phosh: sway is a Wayland client of phoc, in a window of Phosh's size.
  export WAYLAND_DISPLAY=${WAYLAND_DISPLAY:-wayland-0}
  export WLR_BACKENDS=wayland
  # phoc gives sway a window 720 pixels wide (Phosh's 360 at the 2x buffer phoc asks of a
  # nested client): 4/3 makes it 540 logical pixels, as on the phone's own screen.
  echo 'output * scale 1.333333' >> "$config"
fi
exec sway --config "$config"
