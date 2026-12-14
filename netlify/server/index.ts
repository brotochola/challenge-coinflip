/**
 * The mock game server on Netlify, as it was received, at the same address as the game.
 *
 * Netlify serves the built game (game/dist) from its CDN. Any request that is not one of
 * those files, such as the socket at /games/coinflip, reaches this process. The mock keeps
 * its sessions in memory, so netlify.toml allows a single instance.
 */
import fixtureFile from '../../fixtures/default.json' with { type: 'json' };
import { validateFixture } from '../../src/config.ts';
import { startServer } from '../../src/server.ts';

const fixture = validateFixture(fixtureFile);

await startServer({
  fixture,
  seed: fixture.seed,
  // The server of the brief: delayed replies, failed bets and dropped sockets.
  faults: true,
  port: Number(process.env['PORT']),
  host: '0.0.0.0',
});
