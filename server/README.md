# Game server

Keeps a world of the game open day and night on your own computer, with nobody's hero standing in for it. Friends open
the normal game page, choose **Join a friend** and type the world's four-letter code, just as when a friend's phone hosts.

## Set it up

On a Mac or a Linux computer with [Node](https://nodejs.org) 20 or newer, in a terminal:

    git clone https://github.com/nbrawand/gravehaven
    cd gravehaven/server
    ./install.sh "Our world"

It makes a world and prints its code, which is also kept in `data/CODE.txt`. From then on:

- It runs in the background and starts again by itself: on a Mac when you log in, on Linux when the computer starts.
- A Mac is kept from going to sleep by itself. Closing the lid still puts it to sleep; friends then wait until it wakes.
- Worlds are saved as files in `data/`, with the first save of each of the last seven days of play. Copy that folder to back them up.
- `./worlds.sh` lists the worlds, their codes and when each was last played.
- A world with nobody in it stands still. The code keeps working.
- `./install.sh "Another name"` makes one more world; the earlier ones stay open under their own codes.
- After a game update: `git pull && ./install.sh "Our world"`. To stop: `./uninstall.sh`. Neither touches the worlds.

On a Mac, put the folder in your home folder, not in Documents, Desktop or Downloads, where background programs may not look.

It meets friends the way a phone does: through the free public [PeerJS](https://peerjs.com) matchmaking server, which sees
the players' internet addresses, and then directly from computer to phone. No router settings are needed. Some strict
networks, such as in offices and schools, may not let a direct connection through. Anyone who has the code can play.

## When versions differ

A friend's page and this server compare versions when the friend joins. If the difference does no harm the friend is told
and plays on. If the two cannot play together, the friend is told who has to update. This server writes both to its log
(`data/server.log` on a Mac, `journalctl -u mattbox` on Linux), as `VERSIONS DIFFER` or `THIS SERVER IS TOO OLD`.

## What is here

`server.js` runs the worlds, `by-code.js` and `node-peer.js` let friends in by code, `world.js` opens a world with the
game's own rule files (copied from the folder above by `sync-game.js`), `store-file.js` and `queue.js` keep the saves.
