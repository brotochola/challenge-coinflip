# Load plan

The brief asks for a game that can be played in under 3 s on 1.6 Mbps down, 750 kbps up and 150 ms. This is each step taken to get there, with its numbers, and what was tried and left out.

## How it is measured

- **On a real phone:** a Moto G84 with Chrome, on Wi-Fi shaped to the network of the brief for both the files and the WebSocket. 8 loads of each version, taking turns.
- **On this PC:** Chrome headless at 390×844, with Chrome's own throttling set to the brief and an empty cache, 6 loads of each version, taking turns. Chrome slows down the files but not the WebSocket, so with the server on the same PC the connection costs almost nothing. These numbers are good for comparing two builds, not for promising a time.

## Done

| Step | Before | After | Where |
|---|---|---|---|
| The relief and the fonts are asked for in the HTML, not found later in the script and the styles | Found late | 0.15 s less to the first flip | PC |
| The socket opens from the HTML, before the script arrives | 2.35 s to the first flip | **1.96 s** | Moto G84 |
| The styles of the first screen go inside the HTML when the game is built | 0.72 s to the first paint | **0.41 s** | PC |

First load today: 191 KB in 8 files (9 before the styles went inside the HTML). The sounds are downloaded after the game can be played.

## Tried and left out

| What | Why not |
|---|---|
| AVIF for the pictures | Lighter, but iPhones that stayed on iOS 15 and older Edge cannot read it, so every picture would need a WebP copy and code to choose. Every browser the build targets (Chrome and Edge 111, Firefox 114, Safari 16.4) reads WebP. |
| PNG | Several times heavier than WebP, and it looks the same. |
| A stronger WebP compressor for the relief | It was already at the slowest and finest setting. Only a lower quality would save more: 15 KB, about 0.07 s, and the coin would have to be checked by eye. |
| WebAssembly | The load waits for the network, not the processor. Our code takes 0.3 ms per frame. |

## Next, not done

1. **Fonts with only the characters the game uses.** From 278 to about 120 characters each: 36 KB to about 18 KB, about 0.09 s. The licence reserves the name "Saira" for the original font, so the cut one needs another name.
2. **Ask for the quote together with the hello.** The server answers in order and hello stays the first message, so the quote would not wait for the welcome. One trip less, about 0.15 s with the server far away.
3. **A real cheap Android phone and an iPhone.**
