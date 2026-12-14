# Coin Toss

A coin flip for phones, played against Draftea's mock game server. The server decides every result. The client bets, waits, and lands the coin on the side it was told, also when the connection fails in the middle.

## Play it

**https://coin-toss-brotochola.netlify.app**, on a phone or a computer.

The mock server runs there too, as I received it and with its faults on: some replies come 2 s late, about 1 bet in 15 fails, and the socket drops every few minutes. After 5 minutes with no players Netlify stops the server, so the first visit after a pause waits for it to start, and every balance starts again at 1000.

## On a real phone

https://github.com/user-attachments/assets/f33f84cc-d6d3-44a5-9189-d4535fb67019

Two minutes on a Moto G84, with the game's sound. The same file is in the repository: [docs/coin-toss-phone.mp4](docs/coin-toss-phone.mp4) (9.6 MB).

| | |
|---|---|
| 0:00 | The loading screen, and the first flips |
| 0:04 | Wins and losses, bets from 10 to 500 with the multiplier the server quotes for each, the history of flips, and "Balance too low" |
| 0:53 | Autoplay |
| 1:10 | Landscape |
| 1:27 | A reload while the coin is in the air: "Finishing your last flip", and the coin lands on the side the server decided |
| 1:45 | The Wi-Fi off and on in the middle of a flip: "Reconnecting…", and the round ends as the server decided |

Four short parts were cut, because they showed my notifications or my browser's history. A caption marks each jump.

## Run it locally

It needs Node 24 and pnpm.

```sh
git clone https://github.com/brotochola/challenge-coinflip.git
cd challenge-coinflip
pnpm install
pnpm play
```

`pnpm play` starts the server, builds the game and prints two addresses. Open **http://localhost:5173** on this computer, or the *Network* one on a phone in the same Wi-Fi. The first time, Windows may ask for permission.

| | |
|---|---|
| `pnpm play --faults off` | A server that never fails |
| `pnpm play --fixture fixtures/chaos.json` | One that fails all the time: half of the bets, and a dropped connection every 45 seconds or so |
| `pnpm play --seed <text>` | Another series of results |
| `pnpm dev` | Reloads when the code changes. Not for measuring: the code is not minified |
| `pnpm test:game` | The tests of the client, against the real mock server |
| `pnpm typecheck:game` | The types |
| `pnpm measure` | The load on the network of the brief, in a phone-sized Chrome. `--url <address>` measures a deployed copy |

**Things to try:** reload while the coin is in the air. Open the game in two tabs. Tap the coin to hurry it, or turn turbo on. Bet everything until there is nothing left.

## Read

| | |
|---|---|
| [DECISIONS.md](DECISIONS.md) | What I chose, against what, and why |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the code is divided, and what a second game would reuse |
| [PERFORMANCE.md](PERFORMANCE.md) | What I measured and what changed because of it |
| [KNOWN_GAPS.md](KNOWN_GAPS.md) | What is missing or rough |
| [AI_LOG.md](AI_LOG.md) | How I worked with an AI tool |

The client is in `game/`. The code of the server is as I received it.

## Time

About 10 hours of mine, from 10 to 14 December. Claude Code wrote most of the code while I decided, reviewed and tested; the [AI log](AI_LOG.md) says how. Where I stopped, and why, is in [KNOWN_GAPS.md](KNOWN_GAPS.md).

## What it uses

- [OGL](https://github.com/oframe/ogl) (Unlicense), a thin layer over WebGL, to draw the coin. It is the only library the player downloads.
- [Vite](https://vite.dev) to build, and [TypeScript](https://www.typescriptlang.org).
- [Saira Semi Condensed](https://github.com/Omnibus-Type/Saira), the font, under the [Open Font License](game/src/framework/ui/fonts/OFL.txt).
- The pictures were made with Gemini.
- The sounds are recordings, cut, levelled and turned into mono AAC for the game:
  - From [Freesound](https://freesound.org), under [CC0](https://creativecommons.org/publicdomain/zero/1.0/) (no credit needed, given anyway): the crowd, the held breath, a goal and a near miss at the Millerntor stadium by [Philipp Feit, Sound Of Sankt Pauli](https://freesound.org/people/itmightgetloud/); goals by [D.jones](https://freesound.org/people/D.jones/sounds/528799/) and [felix.blume](https://freesound.org/people/felix.blume/sounds/241630/); the coin by [el_boss](https://freesound.org/people/el_boss/sounds/677853/), [MrGungus](https://freesound.org/people/MrGungus/sounds/766544/), [FirediesProductions](https://freesound.org/people/FirediesProductions/sounds/557112/) and, on the grass, [johnnydekk](https://freesound.org/people/johnnydekk/sounds/411958/); the whistle by [LudwigMueller](https://freesound.org/people/LudwigMueller/sounds/548549/); the button click by [el_boss](https://freesound.org/people/el_boss/sounds/677861/).
  - A near miss and the chant, from "[Football stadium fans sing after a near miss](https://freesound.org/people/avakas/sounds/263679/)" by avakas, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Two pieces of it are used: the groan of its first seconds, and 12 s of its singing made into a loop.
  - The switches, the window of an alert and the coins of a payout come from slot games I made some years ago.

---

The rest of this file is the README of the mock server.

# Draftea coin-flip mock game server

## What this is

A deterministic coin-flip mock game server. Candidates build a casino coin-flip client against it over a weekend. The server is the single source of truth for outcomes, multipliers and balances: the client sends only `bet`, `pick` and `quoteId`, and whatever the server returns is what was applied. A seeded PRNG drives every outcome and every injected fault, so a run can be reproduced exactly. The server injects faults (latency, internal errors, socket drops, tier shifts, duplicate delivery) that the client must recover from without changing what the server decided. The message contract is described in the challenge brief.

## Requirements and start

Node 24 or newer (`engines` declares `>=24 <27`). The code runs on Node's native TypeScript type stripping, so there is no build step.

```sh
pnpm install
pnpm start
```

The server listens on port 8080 by default. Set `PORT` to override it. The browser test client is served at `http://localhost:8080/`.

## CLI

All flags go after `--` when run through npm.

- `pnpm start` runs the server with `fixtures/default.json`.
- `pnpm start -- --seed <string>` overrides the PRNG seed from the fixture.
- `pnpm start -- --fixture <path>` loads another fixture file.
- `pnpm start -- --faults off` disables all fault injection. `--faults on` is the default.
- `pnpm run seed -- --candidate <name>` prints a reproducible per-candidate seed in the form `<slug>-<YYYYMMDD UTC>`, for example `ana-lopez-20261109`.
- `pnpm run demo` runs a scripted client through connect, quote, round, ack, drop and reconnect. It exits 0 on success.
- `pnpm test` runs the test suite with `node --test`.
- `pnpm run typecheck` runs `tsc --noEmit`.

To give a candidate a seed, run `pnpm run seed -- --candidate "<name>"` and pass the output to `pnpm start -- --seed <seed>`.

## Fixtures

`fixtures/default.json` holds the PRNG seed, the starting balance, the multiplier tiers and the fault rates. To try other values, copy it and load the copy with `--fixture`. The server validates the file at startup (the rules are in `src/config.ts`) and exits without starting if it is invalid.

## Faults

- Latency: probability 0.15 per reply, delays the reply by 2000 ms.
- Internal error: probability 1/15 on `place_round`, returns `INTERNAL` `simulated failure` and creates no round.
- Socket drop: about every 180 s of socket lifetime (±30 s), closes with 1011 `simulated drop`. The session survives.
- Tier shift: probability 0.1 per minute per session, lowers all tiers by 0.05 and pushes `quote_changed`.
- Duplicate delivery: probability 0.05 per reply, sends the same frame twice.

All of these are drawn from the seeded PRNG. `--faults off` suppresses every kind.

## Reading the logs

Every frame the server writes or receives is one JSON line:

```
{"direction":"in|out","userId":...,"sessionId":...,"type":...,"reqId":...,"timestamp":...}
```

Absent fields are `null`. Each injected fault is one line `{"fault":"<kind>",...}`, where the kind is `latency`, `internal_error`, `drop`, `tier_shift` or `duplicate`. A tier-shift revert carries `"revert":true`. A close is logged as `{"type":"close",...,"code":...,"reason":...}` in both directions. A resend after a reconnect carries `"replayed":true`. Timestamps are epoch milliseconds.

To correlate a candidate's behaviour with the server's decisions, match the `reqId` on each `in` line with the `out` lines and any `fault` line that shares it.

## Determinism

With the same seed, the same fixture and the same sequence of client frames and socket events, the server produces byte-identical results and injected faults. A test checks this with an injected clock. With the real clock, outcomes and faults are still identical; only the wall-clock fields (`timestamp`, `createdAt`, `expiresAt`) and the relative timing of events differ.

## Project layout

- `src/`: protocol types, PRNG, clock, config, faults, engine, log, server and the entry point (`main.ts`).
- `client/index.html`: plain browser test client, served at `/`.
- `test/`: `node:test` suites.
- `fixtures/default.json`: default fixture.
- `scripts/`: candidate seed generator (`seed.ts`) and scripted demo (`demo.ts`).
- `CHANGELOG.md`: release notes.
