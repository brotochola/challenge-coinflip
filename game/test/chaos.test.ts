import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFixture } from '../../src/config.ts';
import { mulberry32 } from '../../src/prng.ts';
import { startTestServer } from '../../test/helpers.ts';
import type { CoinRound, Side } from '../src/coinflip/CoinRound.ts';
import { QuoteKeeper } from '../src/framework/round/QuoteKeeper.ts';
import { RoundFlow } from '../src/framework/round/RoundFlow.ts';
import { makeClient } from './helpers.ts';
import type { LossySocket, TestClient } from './helpers.ts';

const BETS = 300;
const LOST_MESSAGES = 0.03;
const FAULTS = ['internal_error', 'drop', 'latency', 'duplicate', 'tier_shift'];

/**
 * Three hundred bets with every fault of the server turned up, plus messages lost in both directions
 * and page reloads. Whatever happens on the way, the money has to add up, and every round that was
 * charged has to be shown once.
 */
test('the money adds up after 300 bets or more on a terrible connection', { timeout: 120_000 }, async (t) => {
  const server = await startTestServer({ fixture: loadFixture('fixtures/chaos.json'), faults: true });
  const random = mulberry32(7);
  const breakSocket = (socket: LossySocket) => {
    socket.loseIncoming = () => random() < LOST_MESSAGES;
    socket.loseOutgoing = () => random() < LOST_MESSAGES;
  };

  const shown: CoinRound[] = [];
  let pendingOnLoad: CoinRound[] = [];
  let client!: TestClient;
  let quotes!: QuoteKeeper<CoinRound>;
  let flow!: RoundFlow<CoinRound, { pick: Side }>;
  const loadPage = () => {
    client = makeClient(server, client?.session);
    client.prepareSocket = breakSocket;
    quotes = new QuoteKeeper(client.connection, 10, server.clock);
    flow = new RoundFlow(client.connection, quotes, server.clock);
    pendingOnLoad = [];
    flow.on('openRound', (round) => pendingOnLoad.push(round));
    client.connection.connect();
  };

  let running = true;
  const time = (async () => {
    while (running) {
      server.clock.advance(250);
      await new Promise((resolve) => setImmediate(resolve));
    }
  })();
  t.after(async () => { running = false; await time; client.connection.close(); await server.srv.stop(); });
  const waitFor = async (condition: () => boolean) => { while (!condition()) await new Promise((resolve) => setImmediate(resolve)); };

  const happened = (fault: string) => server.logs.filter((line) => line.includes(`"fault":"${fault}"`)).length;
  const outcomes: Record<string, number> = {};
  let reloads = 0;
  loadPage();
  for (let bet = 0; bet < BETS || FAULTS.some((fault) => happened(fault) === 0); bet += 1) {
    await waitFor(() => flow.canPlay || pendingOnLoad.length > 0);
    const interrupted = pendingOnLoad.shift();
    if (interrupted !== undefined) {
      shown.push(interrupted);
      await flow.settle(interrupted);
      continue;
    }
    if (random() < 0.3) {
      quotes.setBet([1, 5, 10, 20, 21][Math.floor(random() * 5)]!);
      await waitFor(() => flow.canPlay);
    }
    const outcome = await flow.play({ pick: random() < 0.5 ? 'heads' : 'tails' });
    outcomes[outcome.kind] = (outcomes[outcome.kind] ?? 0) + 1;
    if (outcome.kind !== 'round') continue;
    if (random() < 0.1) {
      // The page reloads before the coin lands: this round has to come back on its own.
      client.connection.close();
      reloads += 1;
      loadPage();
      continue;
    }
    shown.push(outcome.round);
    await flow.settle(outcome.round);
  }
  await waitFor(() => flow.canPlay || pendingOnLoad.length > 0);
  for (const round of pendingOnLoad) {
    shown.push(round);
    await flow.settle(round);
  }
  await waitFor(() => flow.canPlay);

  const cents = (amount: number) => Math.round(amount * 100);
  const expected = shown.reduce((total, round) => total - cents(round.bet) + cents(round.payout), cents(1000));
  assert.equal(cents(flow.balance), expected);
  assert.equal(new Set(shown.map((round) => round.id)).size, shown.length);

  const counts = Object.fromEntries(FAULTS.map((fault) => [fault, happened(fault)]));
  t.diagnostic(`${shown.length} rounds shown, ${reloads} reloads, outcomes ${JSON.stringify(outcomes)}, faults ${JSON.stringify(counts)}`);
});
