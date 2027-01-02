# Gravehaven

A dark fantasy action game seen from above, played alone or with friends in the browser, on phones and computers.
Choose a hero, gather wood, stone and ore, craft tools, chests and gear, build, explore dungeons and towns, and
fight monsters for loot and levels.

Play it at https://gravehaven.com/ and read how to play at https://gravehaven.com/guide/.

## Playing with friends

1. One player opens the page and starts a world. The game shows a four-letter world code.
2. That player sends friends the link from **Copy link** (it is the page address with the code after a `#`),
   or just tells them the code.
3. Friends open the link and tap **Join world CODE**, or open the page, choose **Join a friend** and type the code.

The world lives on the device of the player who opened it, and is saved in that browser. That device has to keep the
page open with the screen on while friends play. If it sleeps, the others wait and are let back in when it wakes.
**Save to a file** on the worlds screen keeps a copy of a world outside the browser.

## Keeping a world open day and night

A Mac or Linux computer can keep a world open with nobody playing on it. One script sets it up and gives you the world's
code; friends join with it on the same page as always. See [server/README.md](server/README.md).

## How it connects

Players' browsers talk to each other directly (WebRTC), through the [PeerJS](https://peerjs.com) library and its free
public matchmaking server. The matchmaking server only helps browsers find each other and sees their internet
addresses. No game data is stored on any server.

## Files

Plain HTML, CSS and JavaScript. `index.html` loads `peerjs.min.js` (PeerJS 1.5.4, MIT licence) and the game's own
scripts; `guide/` holds the how-to-play pages. `version.json` carries a mark of the current build, which the game
reads to offer **Update ready** on its main menu. To run it yourself, serve this folder with any static web server.

## License

Copyright © 2026–2027 nbrawand. All rights reserved. Gravehaven is free to play, but it is not open source:
see [LICENSE.md](LICENSE.md) for what is and is not allowed.
