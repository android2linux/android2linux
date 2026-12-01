# Your own interface, as a session on the login screen

How to run an interface of your own on postmarketOS (a web page, a compositor setup, a shell you are building) as a session you pick on the login screen, next to Phosh. Phosh stays installed and stays the default, so getting back is a log out away.

Reference setup: postmarketOS v26.06 with Phosh and its login screen (Phrog on greetd), sway 1.12 (rc3) and Chromium 156, on a Xiaomi Redmi Note 9 Pro Max (excalibur).

## Contents

- [Why a session and not a kiosk switch](#why-a-session-and-not-a-kiosk-switch)
- [The three files](#the-three-files)
- [What Phosh did that your session must do](#what-phosh-did-that-your-session-must-do)
- [The power key](#the-power-key)
- [The login screen runs Chatty too](#the-login-screen-runs-chatty-too)
- [Restarting the session](#restarting-the-session)
- [Logs and screenshots](#logs-and-screenshots)
- [Going back](#going-back)
- [Last verified](#last-verified)

## Why a session and not a kiosk switch

[The kiosk](chromium-kiosk.md#the-kiosk-greetd-switch) replaces Phosh by pointing greetd at another config: the phone boots straight into your interface, and getting back means SSH and `sudo`. A session is lighter: the login screen lists every file in `/usr/share/wayland-sessions/`, so you add one, pick it when you log in, and pick Phosh again when something breaks. Use the kiosk switch only once the interface is ready to be the only one.

## The three files

**The entry** the login screen lists, `/usr/share/wayland-sessions/myshell.desktop`:

```ini
[Desktop Entry]
Name=My shell
Comment=Log out to go back to Phosh
Exec=/usr/local/bin/myshell-session
Type=Application
```

**The launcher** it names, `/usr/local/bin/myshell-session`, which only starts a script in your home, so you can change the session without `sudo`:

```sh
#!/bin/sh
exec "$HOME/.local/opt/myshell/session.sh"
```

**The session** itself, `~/.local/opt/myshell/session.sh`: a compositor and what runs in it. With sway running Chromium as an app window:

```sh
#!/bin/sh
set -eu
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
export DBUS_SESSION_BUS_ADDRESS=${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}
export XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=myshell
config=$XDG_RUNTIME_DIR/myshell-sway.conf
cat > "$config" <<CONF
default_border none
output * scale 3
input type:touch map_to_output DSI-1
exec chromium --ozone-platform=wayland --no-first-run --user-data-dir=$HOME/.local/share/myshell --app=https://example.org/
CONF
if command -v pulseaudio >/dev/null; then pulseaudio --start || true; fi
exec systemd-cat -t myshell sway --config "$config"
```

Install the first two as root (`install -m 644` for the entry, `install -m 755` for the launcher), make the script executable, then log out of Phosh and pick **My shell** on the login screen.

- `DSI-1` is the panel's output name on this phone; `swaymsg -t get_outputs` lists yours. Without `map_to_output`, touches land at the wrong place when another output appears.
- Scale 3 gives 360 × 800 CSS px on a 1080 × 2400 panel. A plain app window (`--app=`) has no minimum width; an installed web app can't be narrower than 500 px ([why](chromium-kiosk.md#why-the-page-is-opened-as-an-app-window)), so for one use scale 2 (540 px) and zoom the page.
- Its own `--user-data-dir` keeps this Chromium apart from the one you use in Phosh.

## What Phosh did that your session must do

Phosh's session starts things your session doesn't get for free. What was missing when sway ran on its own:

- **Sound.** postmarketOS starts PulseAudio from Phosh's autostart entries. Without them there is no sound until the session starts it (`pulseaudio --start`, above).
- **The session bus address.** Set `DBUS_SESSION_BUS_ADDRESS` before anything uses `gsettings`, NetworkManager's agent or notifications.
- **An on-screen keyboard.** sway has none. Draw one in your interface, as a web page must in the [kiosk](chromium-kiosk.md#no-on-screen-keyboard-in-cage).
- **Locking and the screen going off when idle.** Nothing does it until you add it: `swayidle`, or your interface.
- **Brightness.** Phosh sets it for you. A user can set it without root through logind's `SetBrightness` (`busctl call org.freedesktop.login1 /org/freedesktop/login1/session/auto org.freedesktop.login1.Session SetBrightness ssu backlight <device> <value>`, the device from `/sys/class/backlight/`).

## The power key

With Phosh gone, nobody claims the power key, and logind's default for a short press is to **power the phone off**. Hold that back, and give sway the key instead:

1. Start sway under an inhibitor, so logind leaves the key alone while the session runs:
   ```sh
   exec systemd-cat -t myshell systemd-inhibit --what=handle-power-key --who=myshell \
     --why="the session handles the power key" sway --config "$config"
   ```
2. Bind the key in sway, `--locked` so it works with the screen off:
   ```
   bindsym --locked XF86PowerOff exec ~/.local/opt/myshell/power-key
   ```
3. The script turns the screen off when it shows, else on. The panel's first commit after it was off can fail, so it asks again until the output reports power:
   ```sh
   #!/bin/sh
   if swaymsg -r -t get_outputs | grep -q '"power": true'; then
     swaymsg output '*' power off >/dev/null
   else
     for i in 1 2 3 4 5 6; do
       swaymsg output '*' power on >/dev/null
       sleep 0.4
       swaymsg -r -t get_outputs | grep -q '"power": true' && break
     done
   fi
   ```

4. Optionally, a **hold** for a power menu, as on Android: bind the release too, and let the script time the press. A release within half a second is a short press (the toggle above); a press still down after half a second is a hold, which wakes the screen and tells your interface. Holding for many seconds still powers the phone off in hardware (the PMIC's own reset), which stays the way out of a frozen screen.
   ```
   bindsym --locked --no-repeat XF86PowerOff exec ~/.local/opt/myshell/power-key press
   bindsym --locked --release XF86PowerOff exec ~/.local/opt/myshell/power-key release
   ```
   ```sh
   #!/bin/sh
   down=$XDG_RUNTIME_DIR/myshell-power-down
   screen_on() { for i in 1 2 3 4 5 6; do swaymsg output '*' power on >/dev/null; sleep 0.4
     swaymsg -r -t get_outputs | grep -q '"power": true' && break; done; }
   case "$1" in
     press)
       [ -f "$down" ] && exit 0   # a press is already being timed
       token="$$ $(date +%s)"; echo "$token" > "$down"
       ( sleep 0.5
         [ "$(cat "$down" 2>/dev/null)" = "$token" ] || exit 0
         echo held > "$down"
         swaymsg -r -t get_outputs | grep -q '"power": true' || screen_on
         pkill -USR1 -f '^[^ ]*/myshell-backend( |$)'   # tell the interface: open the menu
       ) </dev/null >/dev/null 2>&1 & ;;
     release)
       [ -f "$down" ] || exit 0
       if [ "$(cat "$down")" = held ]; then rm -f "$down"; exit 0; fi
       rm -f "$down"
       if swaymsg -r -t get_outputs | grep -q '"power": true'; then swaymsg output '*' power off >/dev/null; else screen_on; fi ;;
   esac
   ```
   `--no-repeat` matters: sway repeats a held key's binding, and a repeat would replace the "held" marker, so the release would count as a short press and turn the screen off under the menu (sway 1.12 has the flag; the script's guard covers versions without it). The signal is one way to reach your interface; a socket or file works too. BusyBox's `pkill -x` compares the **whole command path**, not the process name, so `pkill -x myshell-backend` matches nothing: match the command line with `-f`, anchored so it can't match the script itself. Over the lock screen, offer only Restart and Power off: signing out from there leaves the lock.

Don't rely on the key reaching your interface as a key press: with the screen off it may not, and the phone then can't be woken. If the interface needs to know (to lock, say), have it follow the output's state: `swaymsg -m -t subscribe '["output"]'` prints a line whenever it changes.

## The login screen runs Chatty too

The login screen (Phrog) runs a small session of its own as the `greetd` user, and that session starts the XDG autostart entries, **Chatty's and GNOME Calls' daemons** among them. Chatty takes every SMS off the modem into its database and deletes it from the modem: here into `/var/lib/greetd/.purple/chatty/db/chatty-history.db`, where nobody reads it. An interface that reads SMS from ModemManager then sees nothing. It only takes a moment at the login screen (a log out, a greetd restart).

Turn both off for the login screen's user only; your Phosh session keeps them:

```sh
sudo mkdir -p /var/lib/greetd/.config/systemd/user /var/lib/greetd/.config/autostart
sudo ln -sf /dev/null /var/lib/greetd/.config/systemd/user/sm.puri.Chatty-daemon.service
sudo ln -sf /dev/null /var/lib/greetd/.config/systemd/user/calls-daemon.service
printf '%s\n' '[Desktop Entry]' 'Type=Application' 'Name=off on the login screen' 'Hidden=true' \
  | sudo tee /var/lib/greetd/.config/autostart/sm.puri.Chatty-daemon.desktop \
    /var/lib/greetd/.config/autostart/org.gnome.Calls-daemon.desktop >/dev/null
sudo chown -R greetd:greetd /var/lib/greetd/.config
```

A message Chatty already took can be read back from its database with Python's `sqlite3` (tables `messages` and `users`; `messages.body`, `messages.time`, the sender in `users.username`). Phosh's own Chatty does the same in your session, into `~/.purple/chatty/db/`: if you switch between Phosh and your session, read that database too, or turn Chatty's daemon off there.

## Restarting the session

To run a new build of your interface, restart greetd. With an autologin (`initial_session` in greetd's config), greetd starts it only **once per boot**: it leaves `/run/greetd.run` behind, and a restart then shows the login screen instead (with Chatty, above). Remove the marker first, and run the restart from a transient unit so it survives the session it ends:

```sh
sudo systemd-run --on-active=1 --unit=restart-session sh -c 'rm -f /run/greetd.run; systemctl restart greetd'
```

## Logs and screenshots

- `systemd-cat -t myshell` sends the session's output to the journal: `journalctl -t myshell` over SSH. The login screen would otherwise give it the console, where you can't read it.
- A screenshot over SSH needs the session's Wayland socket. The newest one in the runtime directory is your session's:
  ```sh
  ssh pmos 'cd /run/user/$(id -u) && WAYLAND_DISPLAY=$(ls -t wayland-[0-9] | head -1) grim /tmp/screen.png'
  ```

## Going back

Log out (`swaymsg exit` over SSH, or a way out in your interface) and pick Phosh on the login screen. To remove the session, delete the entry and the launcher. While a session is broken, pick Phosh: the entry only adds a choice.

## Last verified

Not yet verified as written: the example session (sway and Chromium as an app window) is to be run on excalibur before this guide is published. The pieces it comes from (the entry and launcher, sway at scale 2 with touch mapped, PulseAudio, the inhibitor and the power key script, `systemd-cat`, logind brightness, `grim` on the newest socket) ran on excalibur with postmarketOS v26.06 from 2026-11-21 to 2026-11-22. The power key's hold, Chatty on the login screen and the greetd restart: 2026-11-28, in the LightOS session.
