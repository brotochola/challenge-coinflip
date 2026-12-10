# AI log

How I used AI tools on this challenge. One tool so far: Claude Code (Claude Opus 5.5), which has access to this repository and a terminal.

Each entry says what I asked, what came back, and whether I kept it, changed it or rejected it.

## 1. Reading the brief and the mock server

- **Asked:** read the brief and the server, and discuss them with me before writing any code.
- **Got:** a list of server behaviours the brief does not mention, each one checked by running a small script against the server:
  - A reply counts as delivered when it leaves the server, not when it arrives. If the phone loses signal at that moment, the reply is never sent again. Only `welcome.openRound` can be trusted.
  - Asking for the same quote twice invalidates the first one.
  - Acknowledging a round twice returns `INTERNAL`, the same code as a real failure.
  - A second connection with the same `userId` gets the session without knowing the `sessionId`.
  - `INSUFFICIENT_BALANCE` exists and is not in the brief.
- **Kept.** The recovery rules are built on this list.

## 2. How to draw the coin

- **Asked:** which stack to use.
- **Got:** PixiJS, with the coin drawn by a custom shader that ray-traces a 3D cylinder.
- **Kept** PixiJS. **Rejected** the shader: I was going to supply the coin art anyway, and a shader is one more thing to maintain for a coin that two flat images can represent. The tool agreed that squashing the visible face by the cosine of the angle gives the same outline.

## 3. Where the controls live

- **Asked:** first for every control to be a class extending `PIXI.Container`, and later whether HTML would be better, and whether HTML buttons are a security problem.
- **Got:** a recommendation for HTML controls over a Pixi scene: sharp text, CSS layout for portrait and landscape, screen readers, and buttons that can show up before Pixi has loaded. On security, no difference: anyone with DevTools can send socket messages without touching a button, so the server has to validate either way.
- **Changed my mind** and kept the recommendation. The controls are still one class each, over a small base class of our own.

## 4. What happens when a bet fails

- **Asked:** how to handle the 1 in 15 `INTERNAL` errors.
- **Got:** a proposal to never retry, and to tell the player to tap again, because real money should not be bet without asking.
- **Changed it:** retry once automatically, and show our own alert if it fails again. The player already asked for that bet. The server creates no round on `INTERNAL`, so the retry cannot charge twice, and the player sees an error about once in 225 flips instead of once in 15.
- The tool added one limit that I kept: when no reply arrives, the client first asks the server whether the round exists. Only a clear "no" is retried.

## 5. Should there be a database?

- **Asked:** whether the backend needs one.
- **Got:** no. The brief gives us the server and asks only for the client.
- **Kept.** What real money would need is in the decision log instead.
