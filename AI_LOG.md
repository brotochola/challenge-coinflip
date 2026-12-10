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

## 6. The art

- **Asked:** prompts for an image model, with a first one shared by all of them so the style would match.
- **Got:** the tool looked at Draftea's public site, took the palette from its CSS, and wrote a base prompt plus one per image. I made the images with Gemini.
- **Kept** all five images. I also asked whether the buttons needed art. The answer was no, with a mock-up in plain HTML and CSS to prove it, and I kept that look for the game.

## 7. Tests for the recovery code

- **Asked:** nothing specific. The tool wrote the tests together with the connection and the round.
- **Got:** tests that passed, some of them for the wrong reason. They moved a fake clock 20 or 60 seconds in one jump, the connection looked dead, and the reconnection did the job that the code under test should have done. It showed up as tests that failed 1 time in 12.
- **Changed:** time now moves second by second, and the suite was repeated dozens of times. The code was also broken on purpose in twelve ways, to check that a test fails for each one.
