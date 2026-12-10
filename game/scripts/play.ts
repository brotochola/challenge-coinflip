/**
 * Starts everything needed to play: the mock server and the web client.
 *
 *   pnpm play                   the built client, as a player would download it
 *   pnpm dev                    the client with live reload
 *   pnpm play --faults off      --seed, --fixture and --faults go to the server
 *   PORT=8080 pnpm play         fixes the server's port (default: any free one)
 *   GAME_SERVER=ws://host:port  plays against a server that is already running
 */
import { build, createServer, preview } from 'vite';
import { loadFixture, parseArgs } from '../../src/config.ts';
import { makeLog } from '../../src/log.ts';
import { startServer } from '../../src/server.ts';

const CLIENT_ROOT = 'game';
const CLIENT_PORT = 5173;

/** The full log is one line per message. Only the injected faults are worth seeing while playing. */
const faultsOnly = makeLog((line) => {
  if (line.startsWith('{"fault"')) console.log('  ' + line);
});

async function startMockServer(argv: string[]): Promise<string> {
  const args = parseArgs(argv);
  const fixture = loadFixture(args.fixture ?? 'fixtures/default.json');
  const server = await startServer({
    fixture,
    seed: args.seed ?? fixture.seed,
    faults: args.faults,
    port: Number(process.env['PORT'] ?? 0),
    log: faultsOnly,
  });
  return `ws://127.0.0.1:${server.port}`;
}

async function startClient(gameServer: string, liveReload: boolean): Promise<void> {
  const options = {
    port: CLIENT_PORT,
    // Listen on the local network too, so a phone can open the game.
    host: true,
    // The client only ever talks to its own origin; Vite forwards the socket.
    proxy: { '/games': { target: gameServer, ws: true } },
  };
  if (liveReload) {
    const dev = await createServer({ root: CLIENT_ROOT, server: options });
    await dev.listen();
    dev.printUrls();
    return;
  }
  await build({ root: CLIENT_ROOT, logLevel: 'warn' });
  const built = await preview({ root: CLIENT_ROOT, preview: options });
  built.printUrls();
}

// `pnpm play -- --seed x` hands the bare `--` over as an argument, and parseArgs rejects it.
const argv = process.argv.slice(2).filter((arg) => arg !== '--');
const liveReload = argv.includes('--dev');
const serverArgs = argv.filter((arg) => arg !== '--dev');

const gameServer = process.env['GAME_SERVER'] ?? (await startMockServer(serverArgs));
console.log(`\n  game server: ${gameServer}`);
await startClient(gameServer, liveReload);
console.log('  On a phone in the same Wi-Fi, open the Network address.\n');
