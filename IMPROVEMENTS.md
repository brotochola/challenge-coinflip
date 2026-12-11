# Improvements

What was improved after the first complete version, and what is still open. The load has its own page, [LOAD_PLAN.md](LOAD_PLAN.md).

## Done

| What | Before | Now |
|---|---|---|
| A round finished after a reload shows what was really bet | The panel said "Pays … To win …" while the coin flew | The bet and the multiplier the server applied, all along |
| A socket that dies in the middle of a bet | Found after 8 s: 4 s waiting for the bet, 4 s more for the question about the open round | Found 4.5 s after the bet: with a request waiting, 1.5 s of silence sends a ping, and 3 s more with nothing arriving opens a new socket. At rest nothing changed. Two tests: one for the 4.5 s, one where every reply is held 2 s and the socket stays |
| Decision 7 said that repeating a bet with no answer "can charge twice" | Wrong for this server | Corrected: while a round is open, a new bet gets `ROUND_OPEN` |
| The load numbers came only from Chrome, which does not slow down a WebSocket | 1.5 s written down | Measured on a real Moto G84 as well: 1.96 s |
| Checked in Firefox 160, headless, on this PC | Only Chrome | Portrait, landscape and desktop: WebGL 2 works, three flips each, no errors or warnings in the console |

## Open

1. **A public link, or a video on a real phone.** The brief asks for one. The mock server keeps the sessions in memory, so it has to run as a single instance, next to the built game, behind one address that forwards `/games` to it.
2. **Escape hurries the flip,** as a tap on the stage does. One line in `framework/Game.ts`.
3. **A short table of what the server does and the brief does not say,** moved from the AI log to ARCHITECTURE.md: `INSUFFICIENT_BALANCE`, `resumed`, the close codes, that at most 50 replies are sent again after a reconnection and never the pushes, and when the money is taken and paid.
4. **The time spent,** in the README.

## Left out

| What | Why not |
|---|---|
| Checking that the payout matches the side that came out | If the server sent a round that did not add up, the game could only reconnect, and it would do it forever. It needs an error screen of its own first. |
| A history of the flips, themes, a balance that counts up | They do not improve what the challenge looks at: the recovery, the feel and the load. |
| WebAssembly | The load waits for the network, not the processor. |
