# Performance

Measured on a real phone, a **Moto G84 5G** (Snapdragon 695, Adreno 619 graphics, Android 14, Chrome 158, a 432×757 page at 2.5 pixels per CSS pixel, 60 Hz), and on a PC with Chrome in a phone-sized window (390×844). Always the built game, never the development server.

On the phone, a copy of the game measured itself and sent the numbers to the PC over the Wi-Fi, and the PC played it through Chrome's remote debugging. When two versions were compared, they took turns in the same session, so that heat or a busy phone would not favour one of them.

The Moto G84 is a mid-range phone. A cheap one, with a weaker graphics card, is still not measured.

## Load

The network of the brief (1.6 Mbps down, 150 ms), with an empty cache. A relay on the PC applies it to the files **and to the WebSocket**. The time is from opening the page to a Flip button that works. Each number is the middle one of eight loads. On a PC, `pnpm measure` does the same with Chrome, and `pnpm measure --vs <dir>` compares two builds.

| Moto G84 | Before | Now |
|---|---|---|
| First paint (the loading screen) | 1.1 s | 1.1 s |
| **First flip possible** | **2.35 s** | **1.96 s** |

On the Wi-Fi as it is, the first flip is possible in 0.3 to 0.75 s.

The PC gave 1.5 s before, with Chrome slowing down the network. Chrome slows down files but not a WebSocket, so that server answered at once. On the phone, with the 150 ms on the socket too, it was 2.35 s. The script arrived at about 1.4 s, and most of what came after it was trips to the server: open the socket, `welcome`, the first quote. Now the HTML opens the socket before the script arrives, and that took the first flip to 1.96 s. Every load of the new version was faster than every load of the old one.

**The public copy**, [coin-toss-brotochola.netlify.app](https://coin-toss-brotochola.netlify.app), measured from the PC with `pnpm measure --url`: Chrome slows its files down to the network of the brief, and the socket goes over the real internet to the server in Ohio, about 160 ms away. The first flip is possible at **2.27 s**, the median of 8 loads (2.03 to 3.91 s), with 217 KB in 11 files as Netlify sends them. The three loads over 3 s are the server holding its welcome or the first quote for 2 s, as it does on purpose with 15 % of its replies; its log says so. Not measured: the first visit after the server has slept, which waits for it to start.

**First load: 203 KB in 9 files.**

| | KB |
|---|---|
| Relief of the coin | 73 |
| Script | 41 |
| Fonts | 36 |
| Stadium, portrait or landscape | 35 |
| The two small coins on the buttons | 12 |
| HTML and CSS | 6 |

The 1.96 s on the phone were measured with a 33 KB script. Autoplay, the history and the coins of the payout added 8 KB after that: about 0.04 s more on the network of the brief, not measured again.

Reflections, confetti, the rays and the night sky weigh nothing, because code makes them.

**The sounds come after: 498 KB in 19 files**, recordings in mono AAC (the click is so small that it goes inside the script). They are asked for when the loading bar is full, so they are not part of the first load and never delay the first flip; nothing can sound before the player's first tap anyway. Decoded, they take about 9 MB of memory: 68 s of sound at 32 kHz. Not measured yet on the phone: a win with the recorded sounds, and that memory.

## On the phone

| Moto G84 | |
|---|---|
| Frames per second, at rest and during a flip | 60 |
| Our code, per frame | 0.4 ms (0.8 ms in the slowest 5 %) |
| Ten minutes of play, 206 flips | 58.7 frames per second all the way |
| Battery temperature in those ten minutes | 37.2 → 37.4 °C, and the phone never slowed itself down |
| Memory of the page in those ten minutes | 1.5 → 1.9 MB of script data, and no elements or listeners left behind |

**Wins used to stop the screen.** A win lost between 7 and 13 frames, with pauses of 50 to 130 ms, while a loss lost one or two. It took three changes, each one found with a trace of the phone:

| Frames lost in a flip, Moto G84 | Normal | Turbo |
|---|---|---|
| A win, before | 9 to 13 | 7 to 8 |
| With the confetti on one canvas | 4.2 | 4.4 |
| And the sounds recorded once | 3.3 | 1.7 |
| And the rays drawn once | **1.7** | **1.1** |
| A loss, for comparison | 1 to 2.4 | 0.6 to 1.8 |

Each row is the average of 5 to 9 flips of each kind. Before, a win had a frame of 67 to 118 ms of work. Now no frame takes 50 ms or more, and a win costs what a loss does. Five more minutes of play with the final version gave 59.5 to 59.8 frames per second, and the memory of the page did not grow.

The phone was charging during the ten minutes, so how much battery the game takes is still not measured.

## On a PC

On the integrated graphics card of the PC (AMD Radeon), drawn at the resolution of a good phone, before the changes of the next section.

| Processor | Frames per second | Our code, per frame | All the work of the page, per frame |
|---|---|---|---|
| Normal | 60 | 0.3 ms | 2.7 ms |
| 4 times slower | 60 | 1.0 ms | 4.8 ms |
| 6 times slower | 60 | 1.2 ms | 8.8 ms |

There are 16.7 ms for each frame. In each flip, between one and three frames arrived late.

**Memory:** 1.6 MB of script data after 20 flips and 1.7 MB after 140, with the same number of elements and listeners on the page. It does not grow with the rounds.

## What changed because of it

| What the numbers said | What I did |
|---|---|
| With three.js, the first flip was possible at 2.6 s, and one load with a slow processor took 3.0 s. The library was 142 KB. | Drew the same coin with OGL. The first flip came down to 1.8 s, and the script is 41 KB today, with everything in it. |
| The relief of each side was a picture in colour. | Joined them in one grey picture, because a relief only has heights. The light of a win, which was also a picture, is now drawn by code. That took 47 KB off, and the first flip was at 1.6 s. |
| The browser found out about the relief and the fonts only when the script and the styles had arrived. | Asked for them in the HTML. It saved 0.15 s. |
| A first try of both 3D versions took about 10 s. | It was the development server, with hundreds of files. Since then, only the built game is measured. |
| On the phone, the first flip was possible at 2.35 s, and after the script arrived most of the time was trips to the server. | The HTML opens the socket as soon as it is read, and the code takes it when it arrives (`earlySocket.ts`). 2.35 → 1.96 s. |
| After that, the first quote still waited for the welcome. | It goes right behind the hello: the server answers in order. 2.27 → 2.09 s with `pnpm measure` on the PC, 6 loads of each version taking turns, with the 150 ms on the socket too. Not measured on the phone yet. |
| In a light test build of Chrome, putting the styles inside the HTML brought the loading screen 0.3 s sooner. | Measured again in the full Chrome: nothing changed, the first paint is at about 1.2 s with or without them. Left out. |
| On a win, the phone spent about 50 ms making sixty confetti elements with an animation each, and then the graphics card had sixty layers to paint. | One canvas, made with the game and empty until a win, with the same throw. I also thought of making the sixty elements in advance and only showing them: that saves the 50 ms, but not the sixty layers. |
| Then about 10 ms went to making the win sound: 36 oscillators in the frame where the win appears, and six more on every bounce. | Each sound is played once into an `OfflineAudioContext` when the scene loads, and from then on that recording is played: one node instead of dozens. Since then the sounds are real recordings, and the rule is the same: each file is decoded once, after the game can be played, and playing it is one node. |
| The same version with the rays hidden lost as few frames as a loss. The rays were two conic gradients under a mask, about 2000 pixels across on that phone, painted right when the win appears. | Each layer is drawn once into a 512-pixel canvas, with the fade already in it (`coinRays.ts`). The browser only scales and turns it. Side by side on the phone, the two versions look the same. |

## Tried and left out

| What | Why not |
|---|---|
| AVIF for the pictures | Lighter, but iPhones that stayed on iOS 15 and older Edge cannot read it, so every picture would need a WebP copy and code to choose. Every browser the build targets reads WebP. |
| PNG | Several times heavier than WebP, and it looks the same. |
| A stronger WebP compressor for the relief | It was already at the slowest and finest setting. Only a lower quality would save more: 15 KB, about 0.07 s. |
| WebAssembly | The load waits for the network, not the processor. Our code takes 0.3 ms per frame. |

## What I would measure and do next

1. A cheap Android phone, playing for ten minutes unplugged: frames, heat and battery. The coin moves even when nobody is playing.
2. An iPhone.
3. The load on a real mobile network, where the connection itself takes longer to open.
4. The quote behind the hello, and the script as it is today, on the phone.
5. Fonts with only the characters the game uses: from 36 KB to about 18 KB, about 0.09 s. The licence reserves the name "Saira" for the original font, so the cut one needs another name.
