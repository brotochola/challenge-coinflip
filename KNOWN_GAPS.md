# Known gaps

What I left out or left rough, and why. The time went first to the bet and its recovery, then to how the flip feels, and then to the documents.

## Not checked

- **Cheap phones.** One real phone was measured, a mid-range Android (Moto G84): 60 frames per second, the first flip possible at 1.96 s on the network of the brief, and no heat in ten minutes of play ([PERFORMANCE.md](PERFORMANCE.md)). I do not know how a cheap graphics card handles the coin.
- **iPhone and Safari.** The sound and the full-screen layout follow what Safari asks for, but nobody has seen them there. On an iPhone with the ring switch on silent, the Web Audio API is silent too, so many players there will hear nothing. That is how Safari treats a page, and I left it.
- **People.** Nobody who does not know how it works has played it.

## Left out on purpose

- **Real money.** There is no login, no currency and no limit. [Entry 12 of the decision log](DECISIONS.md) lists what is missing, and most of it belongs to the server.
- **A second game.** The border between framework and game is protected by a test, but only a second game will show whether it is in the right place.
- **Statistics.** They say nothing new about the client.
- **Other languages.** Every text is in one file for each game, so translating is possible. Formats for money are fixed.
- **Checking that the payout matches the side that came out.** If the server sent a round that did not add up, the game could only reconnect, and it would do it forever. It needs an error screen of its own first.
- **Themes.** They do not improve what the challenge looks at: the recovery, the feel and the load.

## Rough edges

- **Without WebGL 2 the coin is simpler.** It is made of CSS, and its relief is only a picture. I have seen it by turning WebGL off in Chrome, not on a device that really has none.
- **The coin never stops moving,** because that is when the metal looks best. On a phone it means 60 frames per second all the time the game is open, and that uses battery. In ten minutes on the Moto G84 the battery warmed only 0.2 °C, but the phone was charging, so how much battery it takes is not measured. Slowing down after a minute without a tap would fix it.
- **The public copy sleeps.** It runs the mock on a single Netlify Server instance, because the mock keeps its sessions in memory. After 5 minutes with no players Netlify stops it: the next visit waits for it to start, which I have not measured, and every balance starts again at 1000 (the game says that a new session started). Netlify also closes every socket after 30 minutes, and the game reconnects.
- **The server can break the 3 seconds.** It delays some replies by 2 s on purpose. If that happens to the first message or the first quote, the loading screen stays until it arrives.
- **On a slow network the first flip can be silent.** The sounds, 498 KB, start to load when the game can be played, and at the 1.6 Mbps of the brief they need at least 2.5 s. A player who flips at once sees the first flip without its sounds. I accepted that rather than make the load longer ([decision 10](DECISIONS.md)).
- **If the script itself does not arrive,** the loading bar stops at two thirds and nobody explains why.
- **On a very small phone (320×568)** the hint "Pick a side and tap Flip" covers the edge of the coin until the first flip.
- **The history is only this phone's.** The server keeps none, so flips made on another phone or browser are not in it, and clearing the browser's data empties it.
- **With an empty balance** the button gives play money by starting a new session. It only makes sense with this server.
- **The controls have no tests.** The connection, the round and the movement of the coin do.
