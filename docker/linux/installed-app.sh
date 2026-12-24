#!/usr/bin/env bash
# Checks the installed package on a clean Linux (docker/linux/Dockerfile):
#   installed-app.sh libraries   every library the app loads is there, and Node.js is not
#   installed-app.sh opens       the main window opens, with Chromium's sandbox on
set -uo pipefail

case "${1:-}" in
  libraries)
    if command -v node >/dev/null; then echo "Node.js is installed: this computer is not clean." >&2; exit 1; fi
    # No space in the folder: Chromium's fallback sandbox would not start (electron-builder.yml).
    cd /opt/cv-builder || exit 1
    missing="$(for file in cv-builder chrome_crashpad_handler *.so*; do ldd "$file"; done 2>/dev/null | grep 'not found' | sort -u)"
    if [[ -n "$missing" ]]; then
      echo "The package does not bring (add it to electron-builder.yml, deb and rpm):" >&2
      echo "$missing" >&2
      exit 1
    fi
    echo "libraries: all there, without Node.js"
    ;;
  opens)
    export DISPLAY=:99
    Xvfb "$DISPLAY" -screen 0 1920x1080x24 >/dev/null 2>&1 &
    sleep 1
    cv-builder >/tmp/app.log 2>&1 &
    for _ in $(seq 1 60); do
      sleep 0.5
      # The main window, on the screen: the loading screen and a startup problem have the same title but are smaller.
      shown=""
      for window in $(xwininfo -root -tree 2>/dev/null | sed -n 's/^ *\(0x[0-9a-f]*\) "CV Builder".*/\1/p'); do
        info="$(xwininfo -id "$window" 2>/dev/null)"
        width="$(sed -n 's/^ *Width: *//p' <<<"$info")"
        if [[ "$info" == *"Map State: IsViewable"* && "${width:-0}" -ge 1024 ]]; then shown="$width"; fi
      done
      [[ -n "$shown" ]] || continue
      pages=0
      for process in /proc/[0-9]*; do
        command="$(tr '\0' ' ' 2>/dev/null <"$process/cmdline")"
        [[ "$command" == *--type=renderer* ]] || continue
        # 2: the kernel filters what the page's process may ask for (seccomp), part of the sandbox.
        if [[ "$command" == *--no-sandbox* ]] || ! grep -q '^Seccomp:[[:space:]]*2' "$process/status"; then
          echo "The app opened without its sandbox." >&2
          exit 1
        fi
        pages=$((pages + 1))
      done
      [[ "$pages" -gt 0 ]] || continue
      echo "opens: main window shown ($shown px wide), sandbox on"
      exit 0
    done
    echo "The app did not open in 30 seconds:" >&2
    grep -v dbus /tmp/app.log | tail -n 20 >&2
    exit 1
    ;;
  *)
    echo "Usage: installed-app.sh libraries|opens" >&2
    exit 2
    ;;
esac
