import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { FaultConfig } from '../../src/config.ts';
import { streamFor } from '../../src/prng.ts';
import type { TestServer } from '../../test/helpers.ts';
import type { CoinRound, Side } from '../src/coinflip/CoinRound.ts';
import { QuoteKeeper } from '../src/framework/round/QuoteKeeper.ts';
import { RoundFlow } from '../src/framework/round/RoundFlow.ts';
import type { PlayOutcome } from '../src/framework/round/RoundFlow.ts';
import type { SessionStore } from '../src/framework/net/SessionStore.ts';
import { letPass, makeClient, startServer, until, whileTimePasses } from './helpers.ts';

function makePlayer(server: TestServer, session?: SessionStore, bet = 10) {
  const client = makeClient(server, session);
  const quotes = new QuoteKeeper(client.connection, bet, server.clock);
  const flow = new RoundFlow<CoinRound, { pick: Side }>(client.connection, quotes, server.clock);
  const states: string[] = [];
  const openRounds: CoinRound[] = [];
  flow.on('state', (state) => states.push(state));
  flow.on('openRound', (round) => openRounds.push(round));
  return {
    ...client,
    client,
    quotes,
    flow,
    states,
    openRounds,
    heads: () => whileTimePasses(server, flow.play({ pick: 'heads' })),
    settle: (round: CoinRound) => whileTimePasses(server, flow.settle(round)),
    sent: (type: string) => client.sockets.flatMap((socket) => socket.sent).filter((frame) => frame['type'] === type).length,
    async start() {
      client.connection.connect();
      await until(() => flow.canPlay || openRounds.length > 0, 'the player can play');
    },
  };
}

async function setUp(t: TestContext, { faults = {}, seed, bet }: { faults?: Partial<FaultConfig>; seed?: string; bet?: number } = {}) {
  const server = await startServer(faults, seed);
  const players: ReturnType<typeof makePlayer>[] = [];
  t.after(() => { for (const player of players) player.connection.close(); return server.srv.stop(); });
  const join = async (session?: SessionStore) => {
    const player = makePlayer(server, session, bet);
    players.push(player);
    await player.start();
    return player;
  };
  return { server, ana: await join(), join };
}

function roundOf(outcome: PlayOutcome<CoinRound>): CoinRound {
  assert.equal(outcome.kind, 'round');
  return (outcome as { round: CoinRound }).round;
}

const cents = (amount: number) => Math.round(amount * 100);

test('a round goes from the tap to the settled balance, winning and losing', async (t) => {
  const { ana } = await setUp(t);
  const seen = new Set<boolean>();
  while (seen.size < 2) {
    await until(() => ana.flow.canPlay, 'the player can play');
    const before = ana.flow.balance;
    ana.states.length = 0;
    const round = roundOf(await ana.heads());
    const won = round.result === 'heads';
    seen.add(won);

    assert.equal(cents(round.payout), won ? 1950 : 0);
    await until(() => ana.flow.balance === before - 10, 'the bet leaves the balance');
    await ana.settle(round);
    assert.equal(cents(ana.flow.balance), cents(before) - 1000 + cents(round.payout));
    assert.deepEqual(ana.states, ['requesting', 'presenting', 'acknowledging', 'settled']);
  }
});

/** A seed with which the first bet fails and the retry works. Every reply takes two numbers from the same stream. */
function seedFailingOnlyOnce(): string {
  for (let n = 0; ; n += 1) {
    const draw = streamFor(`once-${n}`, 'ana', 0, 'fault');
    const numbers = Array.from({ length: 8 }, draw);
    if (numbers[4]! < 0.5 && numbers[7]! >= 0.5) return `once-${n}`;
  }
}

test('one INTERNAL: retries on its own and charges once', async (t) => {
  const { server, ana } = await setUp(t, { faults: { internalError: { probability: 0.5 } }, seed: seedFailingOnlyOnce() });
  const round = roundOf(await ana.heads());
  assert.equal(server.logs.filter((line) => line.includes('"fault":"internal_error"')).length, 1);
  assert.equal(ana.sent('place_round'), 2);
  await ana.settle(round);
  assert.equal(cents(ana.flow.balance), 100_000 - 1000 + cents(round.payout));
});

test('two INTERNAL: gives up, without charging, and the player can try again', async (t) => {
  const { ana } = await setUp(t, { faults: { internalError: { probability: 1 } } });
  assert.deepEqual(await ana.heads(), { kind: 'not-placed', reason: 'server' });
  assert.equal(ana.sent('place_round'), 2);
  assert.equal((await ana.connection.request('get_balance', {})).balance, 1000);
  await until(() => ana.flow.canPlay, 'the player can play');
});

test('the reply is lost but the bet went in: finds the round and does not bet again', async (t) => {
  const { ana } = await setUp(t);
  ana.socket().loseIncoming = (frame) => frame['type'] === 'round';
  const round = roundOf(await ana.heads());
  assert.equal(ana.sent('place_round'), 1);
  assert.equal(ana.sockets.length, 1);
  assert.ok(ana.states.includes('recovering'));
  await ana.settle(round);
  assert.equal(cents(ana.flow.balance), 100_000 - 1000 + cents(round.payout));
});

test('the connection dies without closing after the bet went in: recovers the round from welcome', async (t) => {
  const { ana } = await setUp(t);
  ana.socket().loseIncoming = () => true;
  const round = roundOf(await ana.heads());
  assert.equal(ana.sockets.length, 2);
  assert.equal(ana.sent('place_round'), 1);
  assert.equal(ana.sent('get_open_round'), 1);
  await ana.settle(round);
  assert.equal(cents(ana.flow.balance), 100_000 - 1000 + cents(round.payout));
});

test('the connection drops before the bet arrives: bets again, once', async (t) => {
  const { ana } = await setUp(t);
  ana.socket().loseOutgoing = (frame) => frame['type'] === 'place_round';
  const outcome = ana.heads();
  await until(() => ana.sent('place_round') === 1, 'the bet is sent');
  ana.connection.reconnect();
  const round = roundOf(await outcome);
  assert.equal(ana.sent('place_round'), 2);
  await ana.settle(round);
  assert.equal(cents(ana.flow.balance), 100_000 - 1000 + cents(round.payout));
});

test('ten seconds without connection: does not bet on its own when it comes back', async (t) => {
  const { server, ana } = await setUp(t);
  ana.socket().loseOutgoing = () => true;
  let offline = true;
  ana.client.prepareSocket = (socket) => { socket.loseOutgoing = () => offline; };
  const outcome = ana.flow.play({ pick: 'heads' });
  await until(() => ana.sent('place_round') === 1, 'the bet is sent');
  ana.connection.reconnect();
  await letPass(server, 12);
  offline = false;
  assert.deepEqual(await whileTimePasses(server, outcome), { kind: 'not-placed', reason: 'server' });
  assert.equal(ana.sent('place_round'), 1);
  assert.equal(ana.flow.balance, 1000);
});

test('a reload in the middle of a round brings the same round back, with the multiplier the server applied', async (t) => {
  const { ana, join } = await setUp(t);
  const round = roundOf(await ana.heads());
  ana.connection.close();

  const reloaded = await join(ana.session);
  assert.deepEqual(reloaded.openRounds, [round]);
  assert.equal(reloaded.flow.state, 'presenting');
  assert.equal(reloaded.flow.balance, 990);
  assert.equal(reloaded.flow.canPlay, false);
  await reloaded.settle(round);
  assert.equal(cents(reloaded.flow.balance), 100_000 - 1000 + cents(round.payout));
  await until(() => reloaded.flow.canPlay, 'the player can play');
});

test('a drop while the result is on screen does not present the round twice', async (t) => {
  const { server, ana } = await setUp(t);
  const round = roundOf(await ana.heads());
  ana.connection.reconnect();
  await letPass(server, 1);
  await until(() => ana.connection.status === 'ready', 'it reconnects');
  assert.deepEqual(ana.openRounds, []);
  assert.equal(ana.flow.state, 'presenting');
  await ana.settle(round);
  assert.equal(cents(ana.flow.balance), 100_000 - 1000 + cents(round.payout));
});

test('the answer to ack_round is lost: the round still ends up settled, and paid once', async (t) => {
  const { ana } = await setUp(t);
  const round = roundOf(await ana.heads());
  ana.socket().loseIncoming = (frame) => frame['type'] === 'acked' || frame['type'] === 'balance_changed';
  await ana.settle(round);
  assert.equal(ana.flow.state, 'settled');
  assert.equal(cents(ana.flow.balance), 100_000 - 1000 + cents(round.payout));
});

test('an expired quote with the same multiplier goes unnoticed', async (t) => {
  const { ana } = await setUp(t);
  await ana.connection.request('get_quote', { bet: 10 }); // Asking again kills the quote on screen.
  roundOf(await ana.heads());
  assert.equal(ana.sent('place_round'), 2);
});

/** Leaves a screen that says 1.95 while the server already applies 1.90, because the announcement was lost. */
async function withAnOutdatedMultiplier(t: TestContext) {
  const { server, ana } = await setUp(t, { faults: { tierShift: { probabilityPerMinute: 1, delta: 0.05 } }, bet: 20 });
  await letPass(server, 50);
  ana.quotes.setBet(10);
  await letPass(server, 2);
  await until(() => ana.quotes.current !== null, 'the quote arrives');
  ana.socket().loseIncoming = (frame) => frame['type'] === 'quote_changed';
  await letPass(server, 9);
  assert.equal(ana.quotes.current!.multiplier, 1.95);
  assert.equal(ana.sockets.length, 1);
  return { server, ana };
}

test('the server applies another multiplier: the round says so, next to the one the player saw', async (t) => {
  const { ana } = await withAnOutdatedMultiplier(t);
  const outcome = await ana.heads();
  assert.equal(roundOf(outcome).multiplier, 1.9);
  assert.equal((outcome as { quotedMultiplier: number }).quotedMultiplier, 1.95);
});

test('an expired quote with another multiplier is not accepted on behalf of the player', async (t) => {
  const { ana } = await withAnOutdatedMultiplier(t);
  await ana.connection.request('get_quote', { bet: 10 });
  assert.deepEqual(await ana.heads(), { kind: 'multiplier-changed', from: 1.95, to: 1.9 });
  assert.equal(ana.flow.balance, 1000);
  assert.equal(ana.flow.state, 'idle');
});

test('not enough balance: says so without retrying', async (t) => {
  const { ana } = await setUp(t, { bet: 5000 });
  assert.deepEqual(await ana.heads(), { kind: 'not-placed', reason: 'balance' });
  assert.equal(ana.sent('place_round'), 1);
});

test('a round this page did not know about is shown instead of lost', async (t) => {
  const { ana } = await setUp(t);
  const { quoteId } = ana.quotes.current!;
  const { round } = await ana.connection.request('place_round', { bet: 10, pick: 'tails', quoteId });
  assert.deepEqual(roundOf(await ana.heads()), round);
});

test('another tab takes the game in the middle of a flip: that tab gets the round, and this one can come back', async (t) => {
  const { ana, join } = await setUp(t);
  ana.socket().loseIncoming = (frame) => frame['type'] === 'round';
  const outcome = ana.flow.play({ pick: 'heads' });
  await until(() => ana.flow.balance === 990, 'the bet goes in');

  const other = await join({ ...ana.session });
  assert.deepEqual(await outcome, { kind: 'interrupted' });
  assert.equal(ana.flow.canPlay, false);
  assert.equal(other.openRounds.length, 1);
  await other.settle(other.openRounds[0]!);

  ana.connection.takeOver();
  await until(() => ana.flow.canPlay, 'the first tab can play');
  assert.equal(ana.flow.balance, other.flow.balance);
});

test('the session is lost in the middle of a flip: says so, and does not bet in the new one', async (t) => {
  const { server, ana } = await setUp(t);
  ana.socket().loseOutgoing = (frame) => frame['type'] === 'place_round';
  const outcome = ana.flow.play({ pick: 'heads' });
  await until(() => ana.sent('place_round') === 1, 'the bet is sent');
  ana.session.sessionId = 's_expired';
  ana.connection.reconnect();
  // Until the server sees the close, it gives the same player their session back, whatever the id says.
  await server.waitForLog((line) => line['type'] === 'close');
  assert.deepEqual(await whileTimePasses(server, outcome), { kind: 'session-lost' });
  assert.equal(ana.sent('place_round'), 1);
  await until(() => ana.flow.canPlay, 'the player can play');
});
