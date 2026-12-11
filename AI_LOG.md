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

## 8. Dropping PixiJS

- **Got** earlier, and kept until then: PixiJS for the scene (entry 2).
- **Asked:** with the first version running, I saw the coin off-centre after resizing the window, and big and in the wrong place for one frame after a reload. I asked whether we needed Pixi at all, if all it did was turn one coin.
- **Rejected** the tool's original recommendation. The coin is now CSS: two pictures back to back, turned in 3D by the browser. The code the player downloads went from 89 KB plus Pixi's own files to 9 KB (compressed), and both bugs went away, because CSS places the coin and no code has to measure anything.
- **What it costs:** a game with hundreds of moving objects would still need an engine. The framework gives each game an empty stage, so that game can bring its own.

## 9. A setting that hid the animation

- **Asked:** for the coin to be pure CSS and look good.
- **Got:** a first version that skipped the whole flip when the system asks for reduced motion. The tool noticed when it filmed the result, because the coin did not move: my own PC reports that setting, as Windows does whenever its window effects are turned off.
- **Changed:** the flip always plays, since it is how the player gets the result. The celebration is reduced only on touch screens, where people choose that setting on purpose.

## 10. A coin in real 3D

- **Asked:** I had made a 3D coin with another tool and liked it. I asked whether we could have light and shadow, with the coin falling on the pitch and then coming up to the player, and to talk about it before writing any code. Then I asked to see it in three.js, and to measure how long it took to load.
- **Got:** the coin in three.js, with metal, reflections and a shadow, and a measurement: 2.6 s to the first flip, against 1.2 s for the CSS one.
- **Kept** the coin, and not the library. I had seen OGL, which is much smaller, and asked for the same coin with it. It took 1.6 s.
- **Rejected** the first OGL version: the coin looked pixelated, as if the renderer were worse. The cause was not the library. The reflections were read without smoothing, and the compression of the relief left faint squares. With both fixed, it looks like the three.js one.
- **What changed since entry 2:** there I rejected a shader for the coin, and now there are three. That one would have drawn the same outline as two flat pictures. These give something the pictures cannot: light that moves over the relief.

## 11. Measuring the wrong thing

- **Got:** links to try both 3D versions.
- **Corrected:** I opened them with a DevTools profile with the exact numbers of the brief, and each one took about 10 s. The tool had given me the development server, which sends hundreds of files that are not minified. I asked for the built version and for the measurement to be done by the tool, always in the same way.
- **Kept** from that: a script that loads the built game three times with an empty cache, and one rule, which is to look only at built versions.

## 12. The camera

- **Asked:** for the background to go down when the coin goes up.
- **Got:** a background that moved 8% of the screen on a timer. The tool showed captures where it worked.
- **Rejected:** I flipped the coin and saw nothing. It was too little, and it did not feel like a camera that follows the coin.
- **Got** then: a camera that goes after the coin, with the stadium left below and a night sky on top.
- **Changed** twice more: the coin landed too low on a wide screen, and I wanted the camera to look down a bit at the end, with the coin never over the buttons. The tool told me that the coin never touched them, and later corrected itself: on one small phone it did, by 5 pixels. Both came from measures it had guessed. With the real ones, read from 16 screens, the coin does not touch the buttons on any.

## 13. The reduced motion setting, again

- **Got** in entry 9, and kept: the calm version only on touch screens.
- **Corrected:** that rule was wrong too. The phone mode of DevTools counts as a touch screen, so a PC with the Windows effects turned off got the calm version in it, with no confetti and a still camera. Now the setting counts everywhere except on Windows.

## 14. The sounds

- **Asked:** where the sounds came from.
- **Got:** nowhere: the code made them with tones and noise, so there was nothing to download and no license to mention. The tool said that it cannot hear them, and that it had only checked that they start with the first tap and are not too loud.
- **Kept** for a day, then **rejected.** I did not like them, and I was not sure they would sound the same on every phone. I asked for real recordings played with the Web Audio API, and for a football ground: a goal when you win, the "uhhh" of a near miss when you lose, a crowd always behind, and a chant with no words you can understand after a few wins.
- **Got:** forty candidates from Freesound, CC0 only, each cut where its loudness said the roar or the groan was and encoded as the game would play it, on a page with the tool's own picks ticked and a button that played a whole flip. Then the player in the framework and the layers in the game.
- **Corrected:**
  - Its "uhhh"s were a crowd in a studio. I asked for a real ground; it found three more, and I found the two clearest myself (one of them CC BY, so it is credited in the README).
  - The chant has to go over the crowd, not instead of it, and the step from the crowd to a goal cannot have a silence. The tool found why there was one: its simulation turned the crowd down under the goal, and the goal started from the quiet before the shout.
- **Changed again,** after hearing it in the game: the crowd lower and low-passed at 8 kHz so it covers nothing, the coins of the payout louder (the goal buried them), another button click, and during a streak only the chant. With a whole stadium singing, the crowd under it was only noise.
- **Changed a third time:** the held breath made the crowd sound louder on every flip, and the "uhhh" was louder than the goal. I left the levels to the tool: the breath at about 6 dB over the crowd, the "uhhh" under the goal, and the breath and the chant low-passed like the crowd.
- **My idea, its build, and then out:** a Play button at the end of the loading screen, so the crowd could sound from the start without making the load longer. It appeared at the moment the bar used to go. I took it out: it was one more tap before the first bet. The crowd starts with the first tap, whatever it touches.
- **Kept:** after checks in a muted Chrome that every throw plays its sounds in order, that nothing is downloaded before the game can be played, that a streak brings the chant in and a loss brings the crowd back, and that nothing sounds before the first tap.

## 15. A device with no WebGL

- **Asked:** nothing. While it was testing what could go wrong, the tool found that without WebGL the game stayed on the loading screen forever.
- **Got:** an alert that says that the game could not be loaded.
- **Changed:** we already had a coin made of CSS, from before the 3D one. I asked for it to take its place there, so that those players can play too.
- **Kept:** the same movement for both coins, and the CSS one in a file that is downloaded only when it is needed.

## 16. A last round on the load and the network

- **Asked:** a plan with measurements, run on this PC with the network of the brief, and the improvements it suggested.
- **Got:** a dead connection in the middle of a bet found in 4.5 s instead of 8, the first quote sent right behind the hello (2.27 → 2.09 s to the first flip), Escape to hurry the flip, `pnpm measure`, and a check in Firefox.
- **Corrected:**
  - The tool reported that putting the styles inside the HTML brought the first paint from 0.72 s to 0.41 s. That came from a light test build of Chrome. Measured again in the full Chrome it changed nothing, so it was taken out and written down as tried.
  - Its first comparison had two loads of 3.3 s. They were not a bug: its script had started the server with the faults on, and a quote was held 2 s on purpose.
- **Kept:** each change measured against the version before it, taking turns, and left out when it did not clearly win.

## 17. Coins for the payout, and autoplay

- **Asked:** ideas first, no code: when you win, coins flying to the balance, which goes up little by little and grows a bit with each coin, and white bits or more confetti.
- **Got:** where the coins could come from (the payout, the coin, a fountain), how they could fly, paper falling from the top during a streak, and a warning: decision 8 said that the balance jumps, because a balance that counts would show amounts the server never sent. Its way round it: the coins leave at once, and the number only moves towards the balance the server sends.
- **Corrected:** it is not a new balance. If we had 100 and won 90, the coins take it from 100 to 190, and they leave only after the server answers. Decision 8 now says that both counts move towards a number we already have. Paper only during a streak, and the sounds as they were.
- **Changed by the tool itself:** in its own film of a win on a phone-sized screen the coins were 22 px and got lost over the gold of the win. It made them bigger, with a dark shadow instead of a glow.
- **Asked:** whether we had automatic bets, as many slots do. Another session had left them out on purpose that same day. The tool told me why, the plan it would follow, and what in the documents would have to change.
- **Kept:** Auto next to Flip, and every stop in [decision 15](DECISIONS.md). Checked in a muted Chrome at three sizes: 10 flips that end with a message, and a run with no end stopped by hand while the coin was in the air.

## 18. Reusable pieces of the screen

- **Got:** three dialogs from the tool, the alert, autoplay and the list of flips, each building its own dark backdrop, box, title and buttons, and closing in its own way.
- **Corrected:** I asked for reusable components in the framework, which the others extend. Now there is one `Dialog`: the three extend it, and a dialog of a second game would too.
- **Kept:** after a check in a muted Chrome that the list closes with Escape and gives the focus back to the strip, that autoplay closes with a tap outside, and that an alert (the same player opened in a second tab) closes only with its button.
- **Asked next:** the same for every element of the screen, so that ten games can be made easily. "Choose one of a few" was written three times (the usual bets, the rows of autoplay, heads or tails), and "a number with its name" three more. Now they are `Choices`, `Pick`, `Stepper` and `Stat`, and the coin game has no control class of its own: heads or tails is a `Pick` with two pictures.
- **Kept:** captures before and after, at the same size, that look the same, and the autoplay check run again.
