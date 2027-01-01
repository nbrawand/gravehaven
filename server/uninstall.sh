#!/bin/sh
# Stops the game server that install.sh set up and keeps it from starting again. The worlds in the data folder stay.
cd "$(dirname "$0")"; DATA_DIR="${DATA_DIR:-$(pwd)/data}"
SUDO=""; [ "$(id -u)" = 0 ] || SUDO=sudo
if [ "$(uname)" = Darwin ]; then
  launchctl bootout "gui/$(id -u)/com.mattbox.server" 2>/dev/null; rm -f "$HOME/Library/LaunchAgents/com.mattbox.server.plist"
elif [ -f /etc/systemd/system/mattbox.service ]; then
  $SUDO systemctl disable --now mattbox; $SUDO rm -f /etc/systemd/system/mattbox.service; $SUDO systemctl daemon-reload
fi
P="$DATA_DIR/server.pid"
if [ -f "$P" ]; then ps -p "$(cat "$P")" -o args= 2>/dev/null | grep -q 'server\.js' && kill "$(cat "$P")"; rm -f "$P"; fi
echo "Stopped. The worlds are still in $DATA_DIR"
