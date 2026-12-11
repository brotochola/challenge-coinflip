# Performance

Everything here was measured on a PC with Chrome, with a phone-sized window (390×844) and the built game, never the development server. **No real phone was measured.** The processor of the PC was slowed down 4 or 6 times to get closer to a cheap one. That does nothing to the graphics card, so how a cheap phone draws the coin is still an open question.

## Load

The network of the brief (1.6 Mbps down, 750 kbps up, 150 ms), with an empty cache. The time is from opening the page to a Flip button that works. Each number is the middle one of three loads.

| | Normal processor | 4 times slower |
|---|---|---|
| First paint (the loading screen) | 0.6 s | |
| **First flip possible** | **1.5 s** | **1.6 s** |
| First flip possible, with the server as far as the files | {{FAR1}} | {{FAR4}} |

Chrome slows down files, but not a WebSocket. The first two rows have an unfairly fast server, so for the last row I put a relay in front of it that adds the same 150 ms.

**First load: 192 KB in 9 files.**

| | KB |
|---|---|
| Relief of the coin | 72 |
| Fonts | 36 |
| Stadium, portrait or landscape | 35 |
| Script | 32 |
| The two small coins on the buttons | 12 |
| HTML and CSS | 5 |

Sounds, reflections, confetti and the night sky weigh nothing, because code makes them.

## During a flip

On the integrated graphics card of the PC (AMD Radeon), drawn at the resolution of a good phone.

| Processor | Frames per second | Our code, per frame | All the work of the page, per frame |
|---|---|---|---|
| Normal | 60 | 0.3 ms | 2.7 ms |
| 4 times slower | 60 | 1.0 ms | 4.8 ms |
| 6 times slower | 60 | 1.2 ms | 8.8 ms |

There are 16.7 ms for each frame. In each flip, between one and three frames arrive late.

**Memory:** 1.6 MB of script data after 20 flips and 1.7 MB after 140, with the same number of elements and listeners on the page. It does not grow with the rounds.

## What changed because of it

| What the numbers said | What I did |
|---|---|
| With three.js, the first flip was possible at 2.6 s, and one load with a slow processor took 3.0 s. The library was 142 KB. | Drew the same coin with OGL. The first flip came down to 1.8 s, and the script is 32 KB today, with everything in it. |
| The relief of each side was a picture in colour. | Joined them in one grey picture, because a relief only has heights. The light of a win, which was also a picture, is now CSS. That took 47 KB off, and the first flip was at 1.6 s. |
| The browser found out about the relief and the fonts only when the script and the styles had arrived. | Asked for them in the HTML. It saved 0.15 s. |
| A first try of both 3D versions took about 10 s. | It was the development server, with hundreds of files. Since then, only the built game is measured. |

## What I would measure next

1. A cheap Android phone, playing for ten minutes: frames, heat and battery. The coin moves even when nobody is playing.
2. An iPhone.
3. The load on a real mobile network, where the connection itself takes longer to open.
