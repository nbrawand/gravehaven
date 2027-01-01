#!/bin/sh
# Sets up a game server on this computer: makes a world, prints its four-letter code, and keeps the world open day and
# night. Friends open the normal game page and type the code. Run it again at any time: the world and its code stay.
#   git clone https://github.com/nbrawand/gravehaven && cd gravehaven/server && ./install.sh "Our world"
# Works on a Mac and on Linux. Needs Node 20 or newer. Worlds are saved in server/data (DATA_DIR=... for another folder), the code in data/CODE.txt.
# To update: git pull && ./install.sh
set -e
cd "$(dirname "$0")"; HERE="$(pwd)"
WORLD="${1:-${WORLD:-Our world}}"; DATA_DIR="${DATA_DIR:-$HERE/data}"
case "$WORLD$DATA_DIR$HERE" in *[\"\\%\$\&\<\>]*) echo "Please leave double quotes and the signs % \$ \\ & < > out of the names."; exit 1;; esac
NODE="$(command -v node || true)"
[ -n "$NODE" ] && [ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -ge 20 ] || { echo "Please install Node 20 or newer first: https://nodejs.org"; exit 1; }
echo "Installing..."; npm ci --omit=dev --no-audit --no-fund --silent; "$NODE" sync-game.js >/dev/null
mkdir -p "$DATA_DIR"; rm -f "$DATA_DIR/CODE.txt"; LOG="$DATA_DIR/server.log"

SUDO=""; [ "$(id -u)" = 0 ] || SUDO=sudo
if [ "$(uname)" = Darwin ]; then
  # A program that starts by itself is not allowed into these three folders on a Mac.
  case "$HERE/ $DATA_DIR/" in *"$HOME/Documents/"*|*"$HOME/Desktop/"*|*"$HOME/Downloads/"*) echo "Please put the game folder straight in your home folder, not in Documents, Desktop or Downloads, and run this again."; exit 1;; esac
  PL="$HOME/Library/LaunchAgents/com.mattbox.server.plist"; ME="gui/$(id -u)"; mkdir -p "$HOME/Library/LaunchAgents"
  if launchctl print "$ME/com.mattbox.server" >/dev/null 2>&1; then launchctl bootout "$ME/com.mattbox.server" || true; sleep 3; fi
  cat > "$PL" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.mattbox.server</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$HERE/server.js</string></array>
  <key>WorkingDirectory</key><string>$HERE</string>
  <key>EnvironmentVariables</key><dict>
    <key>WORLD</key><string>$WORLD</string>
    <key>DATA_DIR</key><string>$DATA_DIR</string>
    <key>NO_SLEEP</key><string>1</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
PLIST
  launchctl bootstrap "$ME" "$PL"
  HOW="It starts again whenever you log in to this Mac, and keeps the Mac from going to sleep by itself. Closing the lid still puts it to sleep, and nobody can play until it wakes.
Stop it for good: ./uninstall.sh (the worlds stay)    Its log: $LOG"
elif [ -d /run/systemd/system ] && { [ -z "$SUDO" ] || command -v sudo >/dev/null; }; then
  $SUDO tee /etc/systemd/system/mattbox.service >/dev/null <<UNIT
[Unit]
Description=Game server
After=network-online.target
Wants=network-online.target
[Service]
User=$(id -un)
WorkingDirectory="$HERE"
Environment="WORLD=$WORLD" "DATA_DIR=$DATA_DIR"
ExecStart="$NODE" server.js
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
  $SUDO systemctl daemon-reload; $SUDO systemctl enable --quiet mattbox; $SUDO systemctl restart mattbox
  HOW="It starts by itself after a reboot. Stop it for good: ./uninstall.sh (the worlds stay)    Its log: journalctl -u mattbox"
else
  PIDF="$DATA_DIR/server.pid"
  if [ -f "$PIDF" ] && ps -p "$(cat "$PIDF")" -o args= 2>/dev/null | grep -q 'server\.js'; then kill "$(cat "$PIDF")"; sleep 3; fi
  WORLD="$WORLD" DATA_DIR="$DATA_DIR" nohup "$NODE" server.js >>"$LOG" 2>&1 </dev/null &
  echo $! > "$PIDF"
  HOW="This computer has no systemd, so run this script again after a reboot. Stop it: ./uninstall.sh (the worlds stay)    Its log: $LOG"
fi
printf 'Making the world'; i=0
while [ ! -s "$DATA_DIR/CODE.txt" ]; do i=$((i+1)); [ $i -gt 90 ] && { echo; echo "It has not got through to the matchmaking server yet. It keeps trying; the code will be in $DATA_DIR/CODE.txt"; echo "$HOW"; exit 1; }; printf .; sleep 1; done
echo; echo; echo "  The code is  $(cat "$DATA_DIR/CODE.txt")"; echo "  Friends open the game, choose Join a friend and type it."; echo
echo "The code is also in $DATA_DIR/CODE.txt, and ./worlds.sh lists all your worlds."; echo "$HOW"
