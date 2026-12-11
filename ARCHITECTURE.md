# Architecture

The client is in `game/`. The mock server (`src/`, `client/`, `test/`, `scripts/`) is as we received it.

```mermaid
flowchart TB
  server[("Game server<br/>decides results, multipliers, balances")]

  subgraph framework["framework/ · the same for every game"]
    direction TB
    net["net/<br/>ServerConnection: socket, request ids, ping, reconnection<br/>protocol: checks every message"]
    round["round/<br/>RoundFlow: one bet, from the tap to the settled balance<br/>QuoteKeeper: a valid quote for the bet on screen<br/>AutoPlay: whether the next automatic bet may go"]
    game["Game<br/>puts the parts together and tells the player what is going on"]
    ui["ui/ and audio/<br/>balance, bet, quote, loading, sound<br/>Dialog, which the alerts, autoplay and the history list extend"]
  end

  subgraph coinflip["coinflip/ · only this game"]
    direction TB
    coingame["CoinFlipGame extends Game"]
    coin["Coin<br/>coinMotion (sums) → coinScene (WebGL)<br/>or CssCoin (no WebGL 2)"]
    side["SidePicker, texts, sounds, art"]
  end

  server <-- "WebSocket" --> net
  net -- "replies and pushes" --> round
  round -- "a round the server sent" --> game
  game -- "present(round)" --> coingame
  game -- "numbers to show" --> ui
  ui -- "taps" --> game
  coingame -- "land on tails" --> coin
  coingame --> side
```

## Where the server ends

Results come in through `ServerConnection`, one message at a time, and a message with the wrong shape is dropped. `RoundFlow` turns them into one thing: a round, or the reason why there is none. `Game` gives that round to `present(round)`, and that is **the only door between the server and the animation**. The coin receives a side and nothing else.

In the other direction, the screen only says what the player did. `Game` sends the bet, the side and the id of the quote.

The balance, the multiplier and the payout are always the last number the server sent. The browser stores the player's id, the session id, the turbo and sound switches, and the last 50 rounds for the history. Only the history's list reads them back, after the same check as a message.

### What the server does that the brief does not say

Each one was checked against the code of the server or with a script, and the recovery is built on them.

| The server | What the client does about it |
|---|---|
| Takes the bet on `place_round` and pays on `ack_round` | The balance shown is always the last one the server sent. The round is acknowledged only after the player saw it |
| Answers `ROUND_OPEN` to a bet while a round is open | A repeated bet cannot charge twice. After `ROUND_OPEN`, the client asks for the open round |
| Answers `INSUFFICIENT_BALANCE` to a bet above the balance | Says so, with its own message |
| Invalidates a quote when the same bet is quoted again, and when it is used | A bet sent during a renewal waits for the new quote |
| Answers `INTERNAL` to a round acknowledged twice, the same code as a real failure | Acknowledges each round once |
| Puts `resumed` in `welcome` | Tells the player when the session expired and a new one started |
| Sends again, after a reconnection, the last 50 replies that never left it, and never the pushes | A reply that left and was lost is not coming back: only `welcome.openRound` can be trusted |
| Closes with 4001 (no player), 4002 (no hello first), 4004 (unknown game), 4009 (the game was opened somewhere else) and 1011 (a simulated drop) | Reconnects after 1011 and any other close. Stops after 4001 and 4004, and asks before taking the game back after 4009 |
| Gives the session to a second connection with the same player, without its session id | The first tab stops and offers "Play here" |

## The life of a bet

```
connecting → idle → requesting → presenting → acknowledging → settled → (next flip)
                        ↓  ↑           ↑
                      recovering ──────┘
```

The coin goes up in `requesting` and stays there. `recovering` means "there was no answer, so I am asking the server whether there is a round". It ends in `presenting` if there is one, and goes back to `requesting` if there is not. After a reload, `welcome` brings the open round and the game starts in `presenting`.

## What a second game has to write

| For dice, for example | In the coin game |
|---|---|
| The fields of its round, and the check for them | `CoinRound.ts`, 18 lines |
| Its own control and its texts | `SidePicker.ts`, `texts.ts` |
| Its scene, drawn with whatever it wants | `Coin.ts` and the files that move it and draw it |
| A class that extends `Game`: `createControls`, `createScene`, `currentChoice`, `launch`, `hurry`, `present`, `celebrate`, `cancelLaunch` and two small ones | `CoinFlipGame.ts`, 88 lines |

It gets the rest for free: connection, quotes, retries, recovery, balance, bet selector, history, alerts, turbo, sound and loading screen.

A game that does not go "bet, wait, result", such as crash, can skip `Game` and use the connection and the quotes on their own.

## Three borders, with a test for them

`game/test/imports.test.ts` reads the imports and fails when one of these is crossed:

1. `framework/` imports nothing from a game.
2. `net/` and `round/` never touch the page. That is why they can be tested in Node against the real server.
3. Nothing on the screen imports the connection or the round.
