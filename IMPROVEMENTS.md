# Improvements

What was improved after the first complete version, and what is still open. The load has its own page, [LOAD_PLAN.md](LOAD_PLAN.md).

## Done

| What | Before | Now |
|---|---|---|
| A round finished after a reload shows what was really bet | The panel said "Pays … To win …" while the coin flew | The bet and the multiplier the server applied, all along |
| A socket that dies in the middle of a bet | Found after 8 s: 4 s waiting for the bet, 4 s more for the question about the open round | Found 4.5 s after the bet: with a request waiting, 1.5 s of silence sends a ping, and 3 s more with nothing arriving opens a new socket. At rest nothing changed. Two tests: one for the 4.5 s, one where every reply is held 2 s and the socket stays |
| Decision 7 said that repeating a bet with no answer "can charge twice" | Wrong for this server | Corrected: while a round is open, a new bet gets `ROUND_OPEN` |
| The load numbers came only from Chrome, which does not slow down a WebSocket | 1.5 s written down | Measured on a real Moto G84 as well: 1.96 s |
| A history of the flips | None: the server has none to ask for | The last 50 flips of each player, kept on the phone: a strip of the newest results by the balance, and the list on a tap ([DECISIONS 5](DECISIONS.md)) |
| The payout reaching the balance | The balance jumped to the new number | Once the server answers the ack, coins fly from the payout to the balance, which walks from the old number to the new one; white paper falls during a streak ([DECISIONS 8](DECISIONS.md)) |
| Automatic bets | Left out on purpose | Auto, next to Flip: a number of flips or no end, an optional loss limit, and a stop before anything the player did not agree to ([DECISIONS 15](DECISIONS.md)) |
| Escape and the keyboard | Only a tap on the stage hurried the flip | Escape does it too. Space and Enter stay with the focused button |
| A tool to measure the load | Scripts kept outside the repo | `pnpm measure`: the network of the brief on the files and on the socket, and two builds taking turns |
| What the server does and the brief does not say | A list in the AI log | A table in ARCHITECTURE.md, each behaviour with what the client does about it |
| Checked in Firefox 160, headless, on this PC | Only Chrome | Portrait, landscape and desktop: WebGL 2 works, three flips each, no errors or warnings in the console |

## Open

1. **A public link, or a video on a real phone.** The brief asks for one. The mock server keeps the sessions in memory, so it has to run as a single instance, next to the built game, behind one address that forwards `/games` to it.
2. **The time spent,** in the README.

## Left out

| What | Why not |
|---|---|
| Checking that the payout matches the side that came out | If the server sent a round that did not add up, the game could only reconnect, and it would do it forever. It needs an error screen of its own first. |
| Themes | They do not improve what the challenge looks at: the recovery, the feel and the load. |
| WebAssembly | The load waits for the network, not the processor. |
