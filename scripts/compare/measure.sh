#!/bin/sh
# One measurement of a running desktop, as "key value" lines: what the system and its browser
# cost in memory, CPU and disk. The same script runs, as root, on carlOS and on Ubuntu.
#
# Memory is PSS (each shared page split between the processes sharing it), so the parts add up
# to what the processes really hold; "used" is MemTotal - MemAvailable, the kernel's own view.

mib() { awk '{ s += $1 } END { printf "%d\n", s / 1024 }'; }

# Browser processes by name: chromium (carlOS), chrome and its crash handler (Google Chrome).
is_browser() { case "$1" in chromium|chrome|chrome_crashpad*|chromium-launch) return 0 ;; esac; return 1; }

browser=""
others=""
count=0
bcount=0
for dir in /proc/[0-9]*; do
  pid=${dir#/proc/}
  # Kernel threads have no command line; they are not counted.
  [ -n "$(head -c1 "$dir/cmdline" 2>/dev/null)" ] || continue
  name=$(cat "$dir/comm" 2>/dev/null) || continue
  count=$((count + 1))
  if is_browser "$name"; then browser="$browser $pid"; bcount=$((bcount + 1)); else others="$others $pid"; fi
done

pss() { for pid in "$@"; do awk '/^Pss:/ { print $2 }' "/proc/$pid/smaps_rollup" 2>/dev/null; done | mib; }

total=$(awk '/^MemTotal:/ { print $2 }' /proc/meminfo)
available=$(awk '/^MemAvailable:/ { print $2 }' /proc/meminfo)
echo "mem_total_mib $((total / 1024))"
echo "mem_used_mib $(((total - available) / 1024))"
echo "browser_pss_mib $(pss $browser)"
echo "rest_pss_mib $(pss $others)"
echo "processes $count"
echo "browser_processes $bcount"

# When the browser's first process started, in seconds since boot (clock ticks of 1/100 s).
first=""
for pid in $browser; do
  start=$(sed 's/.*) //' "/proc/$pid/stat" 2>/dev/null | awk '{ print $20 }')
  [ -n "$start" ] || continue
  if [ -z "$first" ] || [ "$start" -lt "$first" ]; then first=$start; fi
done
[ -n "$first" ] && echo "browser_started_s $((first / 100))"

# CPU busy over 30 seconds, all cores: (total - idle - iowait) / total.
sample() { awk '/^cpu / { print $2 + $3 + $4 + $5 + $6 + $7 + $8 + $9, $5 + $6 }' /proc/stat; }
set -- $(sample); t0=$1; i0=$2
sleep 30
set -- $(sample); t1=$1; i1=$2
echo "cpu_busy_pct $(awk -v t="$((t1 - t0))" -v i="$((i1 - i0))" 'BEGIN { printf "%.1f\n", 100 * (t - i) / t }')"
echo "load1 $(cut -d' ' -f1 /proc/loadavg)"

# Disk the system occupies: every real filesystem (a snap's squashfs is a file on / already).
echo "disk_used_mib $(df -mP -x tmpfs -x devtmpfs -x efivarfs -x overlay -x squashfs 2>/dev/null | awk 'NR > 1 { s += $3 } END { print s }')"

echo "startup $(systemd-analyze 2>/dev/null | head -1 | sed 's/^Startup finished in //')"

# The largest processes, for the record.
for dir in /proc/[0-9]*; do
  [ -n "$(head -c1 "$dir/cmdline" 2>/dev/null)" ] || continue
  kib=$(awk '/^Pss:/ { print $2 }' "$dir/smaps_rollup" 2>/dev/null)
  [ -n "$kib" ] && echo "$kib $(cat "$dir/comm" 2>/dev/null)"
done | sort -rn | head -12 | awk '{ printf "top %s %d\n", $2, $1 / 1024 }'

# Each browser process by its role (--type, and a utility's sub-type), for the breakdown.
for pid in $browser; do
  args=$(tr ' \0' '\n\n' < "/proc/$pid/cmdline" 2>/dev/null)
  role=$(echo "$args" | sed -n 's/^--type=//p' | head -1)
  sub=$(echo "$args" | sed -n 's/^--utility-sub-type=//p' | head -1)
  [ -n "$role" ] || role=browser
  [ -n "$sub" ] && role="$role:$sub"
  kib=$(awk '/^Pss:/ { print $2 }' "/proc/$pid/smaps_rollup" 2>/dev/null)
  [ -n "$kib" ] && echo "proc $role $kib"
done

# Every renderer's size, largest first, to tell one heavy page from many slightly heavier ones.
for pid in $browser; do
  tr ' \0' '\n\n' < "/proc/$pid/cmdline" 2>/dev/null | grep -q -- '^--type=renderer$' || continue
  awk '/^Pss:/ { printf "%d\n", $2 / 1024 }' "/proc/$pid/smaps_rollup" 2>/dev/null
done | sort -rn | tr '\n' ' ' | sed 's/^/renderers_mib /; s/ $//'
echo
