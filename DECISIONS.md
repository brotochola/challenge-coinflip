# Decisions

One entry per choice that mattered: what I decided, what else was on the table, why, and what I would look at again with more time. Numbers come from [PERFORMANCE.md](PERFORMANCE.md).

## Stack

### 1. A small WebGL library for the coin, and no game engine

**Decided:** the coin is drawn with [OGL](https://github.com/oframe/ogl), a thin layer over WebGL, with shaders of our own. Without WebGL 2, a simpler coin made of CSS takes its place. Everything else is HTML and CSS. TypeScript everywhere, Vite to build.

**Options, all of them built and tried:**

| | First flip on the brief's network | Code to download | Verdict |
|---|---|---|---|
| PixiJS | not measured | over 89 KB | A 2D engine to turn one coin. Positioning it also caused two bugs on resize and reload. |
| CSS 3D | 1.2 s | 10 KB | Good for a flat coin. No relief that answers to light, no shadow on the grass. |
| three.js | 2.6 s | 142 KB | Looked right. With a slow processor, one load went over the 3 s limit. |
| **OGL** | 1.6 s, and 1.5 s today | 32 KB | Same picture as three.js. |

These times are from the PC, where Chrome slows down the files but not the WebSocket. They compare the libraries with each other. On a real phone, with the socket slowed too, the first flip is possible at 1.96 s today.

**Why:** the coin is the whole game, so it deserves real light. But the brief puts a limit on the first load, and three.js spent most of it on things we do not use.

**What I gave up:** OGL has no materials. The metal, the reflections and the shadow are about 230 lines of shader that somebody has to understand. Its last release is from January 2025, so I treat it as code we may end up owning: it is small enough for that.

**On a low-end Android phone:** I have not tried one, and that is the first thing I would do. What I know is that our own code takes 1.2 ms per frame with the processor slowed down 6 times, and that the canvas only covers the flight of the coin. If the graphics card were the problem, there is one number to lower (`RESOLUTION` in `coinScene.ts`).

**Without WebGL 2:** the CSS coin of the table came back for those devices. It was cheap because the movement does not know who draws it: `coinMotion.ts` gives a position and a turn for each frame, and `coinScene.ts` or `CssCoin.ts` draws them. It is a separate file that nobody else downloads. The flip is the same, with the same times and the same camera, but the relief does not answer to the light.

**Would revisit:** lowering the resolution on its own when frames arrive late, and changing to the CSS coin if that is not enough.

### 2. With twenty games and five people, the answer would change

**Decided:** for one game, as little as possible. `Game` gives each game an empty stage and does not care how it draws on it.

**With twenty games over two years and a team of five, I would:**

- Choose one engine for each kind of game, not one for every game and not one for all: PixiJS for 2D, which is most of a casino (slots, crash, scratch cards), and OGL for 3D, as in this coin. Five people need shared documentation, tools and people to hire, so the choice is made once for the team. The framework already gives each game an empty stage, so both fit without changing it.
- Load those engines once and share them between games through the cache, so their weight is paid once and not in every game.
- Accept what that costs: two libraries to know instead of one. OGL has a small community and no materials, so the 3D games would share their shaders in the framework. If 3D became common, or a game needed models and physics, I would weigh three.js again: shared through the cache, its weight matters less.
- Turn `framework/` into a package with versions, with its own tests against the mock server, so that a fix in the recovery code reaches the twenty games.
- Add what one game does not need: translations, currencies, limits by country, error reports from real phones.

**Why not now:** it would be guessing. The part I am sure twenty games will share is the connection, the round and the controls, and that part is already separate.

### 3. The controls are HTML, and only the coin is drawn

**Options:** everything inside the canvas, or HTML buttons around it.

**Why HTML:** the text is sharp at any size, CSS does portrait and landscape, buttons work with a keyboard and a screen reader, and the browser handles the touch. In a canvas we would have to write all of that.

**What it costs:** controls and coin are two worlds, and they have to agree on where things are. CSS decides it, and the coin measures the space it was given.

**Is it less safe?** No. Anyone with DevTools can send messages to the socket without touching a button, so the server has to check everything in both cases.

## Server boundary

### 4. A result has one door into the screen

**Decided:** the base class calls `present(round)` with a round the server sent. It is the only way a result gets to the coin. Before that, the game has no result to show, only a coin in the air.

**How outcome data stays out of the presentation:** `Coin` is told "land on tails" and nothing else. It does not know about bets, multipliers or wins. The random number in it only turns the coin a little when it lies on the grass, so that two falls do not look the same. And what is on the screen cannot import the connection: a test reads the imports and fails if that changes.

**The multiplier:** the client never calculates it. It shows the last quote the server sent. Before a flip, the possible win is the bet times that quote, only as a preview. After the flip, the win on screen is `round.payout`, the amount the server paid, even if the quote changed in between.

### 5. After a reload the server is asked, and nothing the browser keeps is trusted

**Decided:** the browser stores the player's id, the session id, whether turbo and sound are on, and the history of flips. Never a balance or a quote, and nothing it stores is read to decide anything about money.

**A drop or a reload in the middle of a flip:**

1. Connect again with the saved `sessionId`, waiting 0.3 s, then 0.6, 1.2, 2.4 and 5.
2. `welcome` brings the balance and the open round. From that round come the side, the bet, the multiplier that was applied and the result, so the controls show what was really bet.
3. The coin goes up and falls on that side, under the message "Finishing your last flip".
4. Only then is the round acknowledged.

If the socket drops but the page stays, the coin just keeps spinning until step 2.

**What it refuses to trust:**

- **The replies the server sends again.** The server counts a reply as delivered when it leaves. If the phone lost its signal at that moment, that reply never comes back. Only `welcome.openRound` and `get_open_round` say the truth.
- **Replies to the previous page.** Each page load puts a random prefix in its request ids, so an old reply cannot be taken for a new one.
- **The phone's clock.** Quotes are renewed 20 s after they arrive, and not when `expiresAt` says.
- **Messages with the wrong shape.** They count as messages that never arrived.

**The history of flips is kept, only to be looked at.** A strip next to the balance shows the last results, and a tap opens the list: what came out, the bet, the multiplier the server applied and the payout. The server has no message for a history, so the client keeps the rounds it received: the last 50 of each player, as the server sent them, on this phone. A round goes in only when its coin has landed, or the strip would tell the result while the coin is in the air, and only once, also when a reload shows it again. Read back, each one goes through the same check as a message, and nothing but the list reads them. The list says "On this phone": flips made somewhere else are not in it. With real money the history would come from the server (entry 12).

### 6. A failed bet is tried again once; a missing answer is asked about, not repeated

**Options:** never repeat a bet with real money, repeat until it works, or repeat once.

**Why once:** the player already asked for that bet. On `INTERNAL` the server creates no round, so repeating it cannot charge twice. With 1 failure in 15, the player would see an error every 15 flips. With one retry it is about 1 in 225. Repeating forever would hide a server that is down.

**What the player sees:**

| What happens | What is shown |
|---|---|
| The first failure | Nothing. The coin is still in the air. |
| The second failure | The coin fades out without landing. "We could not place your bet. You were not charged." Try again or close. |
| The socket drops | "Reconnecting…" if it takes more than half a second. The coin keeps spinning. |
| 10 s with no answer | No more retries on our own. The bet is only repeated if the player asks. |
| The multiplier changed before the bet went in | "It was 1.95× and now it is 1.90×", and the player chooses. |
| The server applied another multiplier | The round is played with the applied one, and a message says so. |

The coin never lands when there is no result, because any side would look like one. And "you were not charged" only appears after the server confirmed that there is no round.

**A lost reply or a slow one:** after 4 s without an answer, the client asks the server whether there is an open round. The server answers in order: if the answer to the second question arrives and the first one did not, the first one is lost. If neither arrives, the connection is dead and it is time to reconnect. The limit is 4 s because the server delays some replies by 2 s on purpose. A dead connection is usually found sooner: while a bet waits, 1.5 s of silence sends a ping, and 3 s more with nothing arriving opens a new socket. That is 4.5 s from the bet, instead of the 8 s of the two timeouts.

**Why ask, and not repeat the bet:** repeating would not charge twice with this server, because while a round is open a new bet gets `ROUND_OPEN`. But the brief does not promise that, and after a `ROUND_OPEN` the client would have to ask for the open round anyway. Asking first gets the same answer with one message less.

**Would revisit:** the cleanest fix is on the server. If the client put an id on each bet and the server accepted each id only once, repeating would always be safe.

### 7. The balance changes when the server says so, and the round closes when the player has seen it

**Decided:** `ack_round` is sent when the coin is in front of the player, not when the result arrives. The balance on screen always ends on the last number the server sent. The payout counts up; once the server answers the ack with the new balance, coins fly from the payout to the balance, and it walks from the old number to the new one, a share with each coin.

**Why:** if the round were closed on arrival, a reload in the middle of the flip would lose it, and the player would see money appear with no explanation. Both counts are animations towards a number we already have: nothing moves until the server has said it.

**What it costs:** a player who leaves before the coin lands is paid when they come back, because this server pays on the acknowledgement. A real casino cannot let a win wait for the player to return: the server would close an open round on its own after a while, and pay it. That is a server rule; the client would not change.

## Presentation and feel

### 8. The coin leaves on the tap, and the slow part is the end

**Options:** wait for the result and then flip, or flip on the tap.

**Why on the tap:** the answer can take more than 2 s. A button that does nothing for that long feels broken, and the same time watching a coin in the air is the best part of the game. So the wait is the anticipation, and it costs nothing.

**What it needs:** a coin that can land on either side from any angle. When the result arrives, the fall is worked out from the angle and the speed the coin has at that moment. A test does it from a thousand moments for each pair of sides.

**The timing:** a normal flip takes a bit over 3 s from the tap to the result, when the server answers at once:

| | |
|---|---|
| Up | 0.42 s |
| Spinning at the top | 0.3 s at least, and as long as the server needs |
| Fall | 0.43 s |
| Two bounces, a wobble and a moment on the grass | 1 s |
| Up to the player, to show the side | 0.62 s |

I tuned it by looking at it, with slow-motion captures of each change. The celebration follows the size of the moment: a win has light, confetti, a goal shouted by the stands and a payout that counts for 0.9 s. A loss is the groan of a near miss and one line, because it happens half of the time and it should not punish.

**Tried and rejected:**

- **Coming down as soon as the answer arrives.** With a fast server the coin went up and down in one go, and there was nothing to wait for. That is where the 0.3 s come from.
- **The coin landing in front of the player,** without touching anything. It looked like a picture turning. Falling on the pitch gives it weight, and coming up shows the result at full size.
- **A background that moves 8% when the coin goes up.** Nobody noticed. Now a camera follows the coin until the stadium is below, and looks down when it lands.
- **A result at the bottom of the screen.** On a wide monitor the coin fell next to the edge, far from where the player was looking. It falls in the centre circle now.
- **Tapping the coin to bet.** Tapping the scene already means "faster", and a tap that can spend money should only exist in one place.

### 9. Turbo changes the time, never the result

**Decided:** a switch that stays on, and a tap on the scene to hurry one flip. Both make the coin go from the air straight to the player, and skip the pitch. About 1 s instead of 3.

**Why it cannot change the result:** turbo only chooses between two movements, and both receive the side from the same round. If there is no round yet, the coin keeps spinning in turbo too. The bet, the request and the acknowledgement are exactly the same, and the tests check that every path ends on the right side, also when the player taps halfway down.

**Option rejected:** no animation at all. The result would appear with no cause, and a casino game where the number just changes feels like it is hiding something.

### 10. What loads before the first flip

**Decided:** the page waits for what the first flip needs and for nothing else: the script, the relief of the coin, the connection and the first quote. On a real Moto G84, on the network of the brief, it took 1.96 s. The whole first load is 203 KB in 9 files today; the 8 KB of script added after that measurement are about 0.04 s more on that network.

**How:**

- The loading screen is in the HTML, over the stadium, so it shows up before any script.
- The relief and the fonts are asked for in the HTML. Before, the browser found out about them when the script and the styles had arrived. It saved 0.15 s.
- The connection opens from the HTML, before the script arrives. On the Moto G84 that took the first flip from 2.35 s to 1.96 s.
- The first quote goes right behind the hello, without waiting for the welcome: the server answers in order. One trip less: 2.27 s to 2.09 s with `pnpm measure` on the PC, where the socket gets the 150 ms too.
- Only one of the two stadiums is downloaded, portrait or landscape.
- Nothing is downloaded for the reflections, the confetti, the rays and the night sky, because code makes them.

**Tried and left out:** putting the styles inside the HTML. In a light test build of Chrome the loading screen came 0.3 s sooner, but the full Chrome showed nothing sooner: its first paint is at about 1.2 s with or without them, so it waits for something else.

**Tried and taken out:** a Play button where the bar was. A browser lets a page make sound only after a tap, and that tap would have let the ground be heard from the moment the game shows. It came at the moment the first flip could be made, so it added no wait, but it put one more tap between the player and the first bet. The crowd starts with the first tap instead, whatever it touches: a side, the bet or Flip.

**The sounds are the second step:** 498 KB of recordings, more than twice the first load, asked for when the bar is full. The first flip does not need them, and a page cannot make a sound before the player's first tap anyway. On a slow network, a player who flips at once may not hear the first coin leave the thumb; I accepted that rather than make the load longer.

### 11. It sounds like a football ground, and the sounds are recordings

**Decided:** from the player's first tap, the crowd is always there, low and without its highs, so that it covers nothing. While the coin is in the air it holds its breath. A win is a goal: the stands shout it and the coins of the payout count. A loss is the "uhhh" of a near miss. After three wins in a row the stands sing, and only the singing is heard until the streak ends and the crowd comes back. The switches and the coins of the payout come from slot games I made some years ago, and the referee's whistle comes with every alert.

**Why recordings:** the first version made its sounds with code, with the Web Audio API, out of tones and noise. They were expensive: on the Moto G84, making the sound of a win took about 10 ms, in the same frame where the win appears. I did not like them either, and I was not sure they would sound the same on every phone. A recording only has to be read.

**How:**

- The Web Audio API plays them: several at once, with no delay, each with its own volume. The `<audio>` tag does that badly on phones.
- Each file is decoded once, after the game can be played. Playing it is one node, never work in the frame of a win or a bounce.
- The crowd under the game is low and without its highs, so it covers nothing. The goal and the "uhhh" are the answer, and they cut through it. A loss happens half of the time, so it never sounds bigger than a win.
- AAC in .m4a, in mono, because every phone and every browser decodes it.

**How I chose them:** from Freesound, with licenses that let a game use them (they are in the README). The tool cut forty candidates and made a page to listen to them, with a button that played a whole flip. I chose by ear, twice: on that page, and then again in the game. The best "uhhh" and the chant come from a recording I found myself.

**Tried and rejected:**

- **Sounds made with code.** Expensive on the phone, and they did not sound like a game.
- **A "uhhh" from a crowd in a studio.** It has to sound like a ground.
- **The chant over the crowd.** With a whole stadium singing, the crowd under it was only noise.
- **A louder crowd and a louder held breath.** Every flip sounded as if the crowd got louder, and a loss was louder than a win.

**Would revisit:** a chant that rewards a streak can push a player to keep going. With real money I would look at it with whoever cares for responsible gaming.

## Trust

### 12. What is missing before real money

**On the server, which is where most of it is:**

- The `userId` in the URL is a name, not a proof. Anyone who knows it gets that player's session and their balance, even without the session id. It needs a short-lived signed token that comes from the login.
- An id for each bet that is accepted only once (entry 6).
- Pay when the round is decided, and not when the client acknowledges it.
- Limits: how often, how much, and from where. Records that can be audited.
- A history of each player's rounds. The client only has what one phone saw.

**On the client:**

- Send the token, renew it, and keep it out of the URL, where it ends up in logs.
- Only `wss`, and a content policy that forbids scripts from other places.
- Amounts as whole cents or text, not as decimals.
- Reports of errors and of rounds that were recovered, to find problems before the players do.
- The history out of the phone's storage, or cleared when the player logs out: on a shared phone, the next person sees the bets.

**What would someone with DevTools try first?**

- **Change the balance or the result on the screen.** It works, on their screen. The next message from the server puts the real number back.
- **Send `place_round` by hand** with another multiplier, a negative bet or more than they have. The multiplier is not in the message at all, and the server refuses the rest.
- **Reload when the coin is about to land on the wrong side.** The round was decided before the coin went up, and it comes back with the same result.
- **Read the result in the socket before the coin lands.** They can, and it is of no use: the bet is already placed.
- **Edit the history in the browser's storage.** It changes their list and nothing else.

Nothing in the client stops them. Nothing in the client needs to.

### 13. Autoplay stops before anything the player did not agree to

**Decided:** Auto, next to Flip, plays ordinary rounds one after another with the side and the bet on the screen: 10, 25, 50 or 100 flips, or no end, and if the player wants, a loss limit of 5, 10 or 25 bets. While it runs the side and the bet are locked, and Flip shows the count and stops it. It stops:

- when it has played its flips;
- before a bet that could take the loss past the limit. The loss counts from the balance when it started, so a win gives room back;
- before a bet the balance does not cover;
- at a multiplier other than the one on the screen when it started, and when the server applied another one to a bet;
- at any alert, when the connection drops, and when the game goes out of sight;
- when the player presses Stop. The coin in the air still lands.

A reload turns it off. A short message says why it stopped, unless an alert already says it.

**Why:** each of those is something the player has to see before the next bet. A round of autoplay is an ordinary round: the same quote, the same ack once the coin is in front of the player, the same history. So the recovery needed nothing new. After each result it waits, 0.9 s after a loss and 1.9 s after a win (less in turbo), so that every result is seen, the coins of the payout included.

**Would revisit with real money:** limits set by the operator, a loss limit that cannot be skipped, and whether it should exist at all. The UK banned it for online slots in 2021.

## Architecture

### 14. One base class for what games share, and borders that a test protects

**Decided:** `Game` has the bet from start to end: connecting, quotes, the round, recovery, alerts, balance, turbo and sound. The coin game extends it and writes what is its own: the scene, the texts, how a round is presented, and which `Pick` the player bets with. The parts of the screen are shared the same way: buttons, choices, the bet, the numbers and every dialog are classes of the framework that a game uses or extends, so a second game gets them with the same look and the same behaviour, and a dialog of its own extends the same `Dialog`.

**A second game, such as dice, would change** `coinflip/` for its own folder: the fields of its round and their check, its control, its scene and its texts. It would not touch the connection, the quotes, the recovery or the bet selector. The [architecture page](ARCHITECTURE.md) has the list of what it has to write.

**Options:** copying the project for each game, which is fast for the second one and a problem from the third on, or a framework made of plugins and settings, which needs more games to know what should be a setting.

**Why a class to extend:** there is one way for a bet to go, and it is delicate. I prefer a game that cannot get the order wrong to one that can assemble it as it likes. The connection, the quotes and the round are separate classes under it, so a game that is different, such as crash with its live multiplier, can use them without `Game`.

**What it costs:** `Game` is the biggest class on the screen side, and a base class grows easily.

## Working method

### 15. What I tested, what I did not, and what I am least sure about

**Tested:** the recovery code, against the real mock server and not an imitation, because the surprises were in the server. The longest test plays 300 bets with every fault turned up, 3% of the messages lost and random reloads. At the end the balance has to match, and every round has to be shown once. I also broke the code on purpose in twelve ways to check that a test fails for each one. The coin has its own tests, because "it lands on the right side" can be checked with sums.

**Looked at, with a script that takes captures:** 26 window sizes, the recovery cases and the load. Also Firefox, on the PC: portrait, landscape and desktop, three flips each, with no errors.

**Not tested:** a cheap phone, Safari or an iPhone, and people. One real Android phone, a Moto G84, was measured: the load, the frames, and ten minutes of play with its heat. There are no tests of the controls, because their errors are visible and cheap.

**Two AI proposals I rejected,** with more in the [AI log](AI_LOG.md):

- **PixiJS for the scene.** It was too much for one coin. I noticed because of two bugs that only existed to keep the canvas in its place.
- **Never repeating a failed bet.** It sounded careful, but it showed the player an error every 15 flips to protect them from a double charge that the server makes impossible.

**Least sure about:** the 3 s of a normal flip. It feels right to me in short sessions, and somebody who plays for half an hour may think otherwise. I would find out by measuring how many players turn turbo on, and after how many flips. If most of them do, the normal flip is too long.
