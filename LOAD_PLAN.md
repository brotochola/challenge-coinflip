# Load plan

The brief asks for a game that can be played in under 3 s on 1.6 Mbps down, 750 kbps up and 150 ms. This is each step taken to get there, with its numbers, and what was tried and left out.

## How it is measured

- **On a real phone:** a Moto G84 with Chrome, on Wi-Fi shaped to the network of the brief for both the files and the WebSocket. 8 loads of each version, taking turns.
- **On this PC, with `pnpm measure`:** the installed Chrome, headless, at 390×844, with an empty cache. Chrome slows down the files to the brief but not the WebSocket, so a relay in front of the mock server adds the same 150 ms to every trip of the socket. `--vs <dir>` compares two builds, taking turns. The PC is faster than a phone, so these numbers compare builds; the phone gives the time to promise.

## Done

| Step | Before | After | Where |
|---|---|---|---|
| The relief and the fonts are asked for in the HTML, not found later in the script and the styles | Found late | 0.15 s less to the first flip | PC |
| The socket opens from the HTML, before the script arrives | 2.35 s to the first flip | **1.96 s** | Moto G84 |
| The first quote goes right behind the hello, without waiting for the welcome | 2.27 s to the first flip | **2.09 s** | PC, `pnpm measure` |

First load today: 193 KB in 9 files. The sounds are downloaded after the game can be played.

## Tried and left out

| What | Why not |
|---|---|
| The styles inside the HTML | A light test build of Chrome showed the loading screen 0.3 s sooner. The full Chrome showed nothing sooner: its first paint is at about 1.2 s with or without them, and the same with the script at the end of the page or without the font preloads. Something else holds that paint, and it is not the styles. |
| AVIF for the pictures | Lighter, but iPhones that stayed on iOS 15 and older Edge cannot read it, so every picture would need a WebP copy and code to choose. Every browser the build targets (Chrome and Edge 111, Firefox 114, Safari 16.4) reads WebP. |
| PNG | Several times heavier than WebP, and it looks the same. |
| A stronger WebP compressor for the relief | It was already at the slowest and finest setting. Only a lower quality would save more: 15 KB, about 0.07 s, and the coin would have to be checked by eye. |
| WebAssembly | The load waits for the network, not the processor. Our code takes 0.3 ms per frame. |

## Next, not done

1. **Fonts with only the characters the game uses.** From 278 to about 120 characters each: 36 KB to about 18 KB, about 0.09 s. The licence reserves the name "Saira" for the original font, so the cut one needs another name.
2. **The quote behind the hello, measured on the phone.**
3. **A real cheap Android phone and an iPhone.**
