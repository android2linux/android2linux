#!/bin/sh
# Installs a build on the phone as a session you can pick on the login screen (Phrog), next to
# Phosh, which stays as it is. Run from the laptop.
#
#   phone/install.sh [--autologin] [SSH-HOST] [TARBALL]   (defaults: phone, phone/dist/carlos-phone.tgz)
# `phone` is an ssh host alias for the device.
#   phone/install.sh --no-autologin [SSH-HOST]
#   phone/install.sh --uninstall [SSH-HOST]
#
# Puts the build in ~/.local/opt/carlos on the phone (state in ~/.local/share/carlos), the
# launcher /usr/local/bin/carlos-session and the entry /usr/share/wayland-sessions/carlos.desktop (root: the phone's sudo password at the
# prompt, or PHONE_PIN). The lock screen has the way back to the login screen.
#
# --autologin makes the phone start in carlOS: greetd logs the user in once at boot (its
# initial_session, in a copy of Phrog's config at /etc/greetd/carlos.toml, which a drop-in points
# greetd at), and carlOS starts on its lock screen. When the session ends, Phrog comes back, with
# Phosh to pick. It takes effect at the next boot; --no-autologin takes it out again.
set -eu
uninstall=0
autologin=0
case "${1:-}" in
  --uninstall) uninstall=1; shift ;;
  --autologin) autologin=1; shift ;;
  --no-autologin) autologin=-1; shift ;;
esac
host=${1:-phone}
here=$(cd "$(dirname "$0")" && pwd)
tarball=${2:-$here/dist/carlos-phone.tgz}
prefix='$HOME/.local/opt/carlos'

if [ -n "${PHONE_PIN:-}" ]; then
  sudo_cmd="printf '%s\\n' '$PHONE_PIN' | sudo -S -p ''"; tty=""
else
  sudo_cmd="sudo"; tty="-t"
fi

dropin=/etc/systemd/system/greetd.service.d/zz-carlos.conf
no_autologin="$sudo_cmd rm -f $dropin /etc/greetd/carlos.toml && $sudo_cmd systemctl daemon-reload"

if [ "$uninstall" -eq 1 ]; then
  ssh $tty "$host" "$no_autologin && $sudo_cmd rm -f /usr/share/wayland-sessions/carlos.desktop /usr/local/bin/carlos-session && rm -rf $prefix ~/.local/share/carlos && echo removed"
  exit 0
fi
if [ "$autologin" -eq -1 ]; then
  ssh $tty "$host" "$no_autologin && echo 'autologin off: the login screen from the next boot'"
  exit 0
fi

[ -f "$tarball" ] || { echo "no build at $tarball: run phone/build.sh" >&2; exit 2; }
# The OS was LightOS before it was carlOS: a phone installed then keeps its build and its state
# (the browser's profile, the person, the tasks) under the old names. They move once; the old names
# stay as links, because the login screen's entry from then (root's, outside ~) still runs
# ~/.local/opt/lightos/session.sh until this script installs the new one with sudo.
ssh "$host" 'for d in .local/opt .local/share; do
  if [ -d "$HOME/$d/lightos" ] && [ ! -L "$HOME/$d/lightos" ] && [ ! -e "$HOME/$d/carlos" ]; then
    mv "$HOME/$d/lightos" "$HOME/$d/carlos" && ln -s carlos "$HOME/$d/lightos"
  fi
done'
scp -q "$tarball" "$host:/tmp/carlos-phone.tgz"
scp -q "$here/session.sh" "$host:/tmp/carlos-session.sh"
ssh $tty "$host" "
  set -e
  rm -rf $prefix && mkdir -p $prefix
  tar xzf /tmp/carlos-phone.tgz -C $prefix --strip-components=1 && rm /tmp/carlos-phone.tgz
  mv /tmp/carlos-session.sh $prefix/session.sh && chmod +x $prefix/session.sh
  # The login screen drops an entry whose program it can't see, and ~/.local is private: the
  # entry runs a root-owned launcher, which runs the user's session.sh.
  printf '%s\n' '#!/bin/sh' '# The carlOS session (carlos phone/install.sh): the build in ~/.local/opt/carlos.' \
    'exec \"\$HOME/.local/opt/carlos/session.sh\" \"\$HOME/.local/opt/carlos\"' > /tmp/carlos-session
  printf '%s\n' '[Desktop Entry]' 'Name=carlOS' 'Comment=The carlOS shell (power key: back to the login screen)' \
    'Exec=/usr/local/bin/carlos-session' 'Type=Application' > /tmp/carlos.desktop
  $sudo_cmd install -m 755 /tmp/carlos-session /usr/local/bin/carlos-session
  $sudo_cmd install -m 644 /tmp/carlos.desktop /usr/share/wayland-sessions/carlos.desktop
  rm /tmp/carlos.desktop /tmp/carlos-session
  # The camera: the backend runs GStreamer's libcamera source (jpegenc, videoflip and multipartmux
  # are in gst-plugins-good).
  apk info -e gstreamer-tools libcamera-gstreamer gst-plugins-good >/dev/null 2>&1 \
    || $sudo_cmd apk add -q gstreamer-tools libcamera-gstreamer gst-plugins-good
  echo \"installed \$(cat $prefix/commit)\"
"
if [ "$autologin" -eq 1 ]; then
  ssh $tty "$host" "
    set -e
    { cat /etc/phrog/greetd-config.toml; printf '%s\\n' '' '# The user logged in once at boot, into carlOS (carlos phone/install.sh --autologin).' '[initial_session]' 'command = \"/usr/local/bin/carlos-session\"' \"user = \\\"\$(id -un)\\\"\"; } > /tmp/carlos-greetd.toml
    printf '%s\\n' '[Service]' 'ExecStart=' 'ExecStart=greetd -c /etc/greetd/carlos.toml' > /tmp/carlos-greetd.conf
    $sudo_cmd install -m 644 /tmp/carlos-greetd.toml /etc/greetd/carlos.toml
    $sudo_cmd install -D -m 644 /tmp/carlos-greetd.conf $dropin
    rm /tmp/carlos-greetd.toml /tmp/carlos-greetd.conf
    $sudo_cmd systemctl daemon-reload
    echo 'autologin on: carlOS from the next boot'
  "
fi
