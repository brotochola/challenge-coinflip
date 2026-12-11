import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { QuoteKeeper } from '../src/framework/round/QuoteKeeper.ts';
import type { FaultConfig } from '../../src/config.ts';
import { connected, letPass, makeClient, startServer, until } from './helpers.ts';
import type { TestClient } from './helpers.ts';

async function setUp(t: TestContext, bet = 10, faults: Partial<FaultConfig> = {}) {
  const server = await startServer(faults);
  const client = makeClient(server);
  t.after(() => { client.connection.close(); return server.srv.stop(); });
  const quotes = new QuoteKeeper(client.connection, bet, server.clock);
  /** What the screen would show, in order. Null is "waiting". */
  const shown: (number | null)[] = [];
  quotes.on('change', (quote) => shown.push(quote?.multiplier ?? null));
  await connected(client);
  await until(() => quotes.current !== null, 'the first quote arrives');
  return { server, client, quotes, shown };
}

const asked = (client: TestClient) => client.socket().sent.filter((frame) => frame['type'] === 'get_quote').map((frame) => frame['bet']);

test('asks for a quote on connecting and shows what the server said', async (t) => {
  const { quotes, shown } = await setUp(t);
  assert.equal(quotes.current!.bet, 10);
  assert.deepEqual(shown, [1.95]);
});

test('changing the bet quickly asks only for the last one, and never shows an old multiplier', async (t) => {
  const { server, client, quotes, shown } = await setUp(t);
  for (const bet of [20, 50, 100, 200, 1000]) quotes.setBet(bet);
  assert.equal(quotes.current, null);
  server.clock.advance(120);
  await until(() => quotes.current !== null, 'the quote arrives');

  assert.deepEqual(asked(client), [10, 1000]);
  assert.equal(quotes.current!.bet, 1000);
  assert.deepEqual(shown.filter((multiplier) => multiplier !== null), [1.95, 1.8]);
});

test('an answer for a bet the player already left is not shown', async (t) => {
  const { server, client, quotes, shown } = await setUp(t);
  quotes.setBet(200);
  server.clock.advance(120);
  quotes.setBet(1000);
  server.clock.advance(120);
  await until(() => quotes.current !== null, 'the quote arrives');
  await until(() => client.socket().received.filter((frame) => frame['type'] === 'quote').length === 3, 'both answers arrive');
  assert.deepEqual(shown.filter((multiplier) => multiplier !== null), [1.95, 1.8]);
});

test('renews the quote before it expires, without blanking the screen', async (t) => {
  const { server, client, quotes, shown } = await setUp(t);
  const first = quotes.current!.quoteId;
  await letPass(server, 20);
  await until(() => quotes.current!.quoteId !== first, 'the renewal arrives');
  assert.ok(!shown.includes(null));
  assert.equal(client.sockets.length, 1);
});

test('betting during a renewal waits for the new quote, because the old one is already dead', async (t) => {
  const { quotes } = await setUp(t);
  const onScreen = quotes.current!.quoteId;
  quotes.renew();
  const taken = await quotes.take();
  assert.notEqual(taken.quoteId, onScreen);
  assert.equal(taken.quoteId, quotes.current!.quoteId);
});

test('shows a multiplier the server changed, and ignores the ones for other bets', async (t) => {
  const { server, client, quotes, shown } = await setUp(t, 10, { tierShift: { probabilityPerMinute: 1, delta: 0.05 } });
  // The server moves its multipliers once a minute. Just before that, leave a live quote for another bet.
  await letPass(server, 45);
  await client.connection.request('get_quote', { bet: 1000 });
  await letPass(server, 15);
  await until(() => client.socket().received.filter((frame) => frame['type'] === 'quote_changed').length === 2, 'the server announces both');

  assert.equal(quotes.current!.multiplier, 1.9);
  assert.equal(shown.at(-1), 1.9);
  assert.ok(!shown.includes(1.75));
});

test('asks again when the answer is lost, and after reconnecting', async (t) => {
  const { server, client, quotes } = await setUp(t);
  client.socket().loseIncoming = (frame) => frame['type'] === 'quote';
  quotes.setBet(50);
  server.clock.advance(120);
  await server.waitForLog((line) => line['type'] === 'quote' && line['direction'] === 'out');
  client.socket().loseIncoming = () => false;
  server.clock.advance(4_000);
  await new Promise((resolve) => setImmediate(resolve));
  server.clock.advance(1_000);
  await until(() => quotes.current?.bet === 50, 'the second attempt arrives');

  const { quoteId } = quotes.current!;
  client.connection.reconnect();
  server.clock.advance(400);
  await until(() => quotes.current!.quoteId !== quoteId, 'it asks again after reconnecting');
});

test('asks for the quote right behind the hello, without waiting for the welcome', async (t) => {
  const server = await startServer();
  const client = makeClient(server);
  t.after(() => { client.connection.close(); return server.srv.stop(); });
  const quotes = new QuoteKeeper(client.connection, 10, server.clock);
  const sentWhile: string[] = [];
  client.prepareSocket = (socket) => {
    socket.loseOutgoing = (frame) => { sentWhile.push(`${String(frame['type'])} while ${client.connection.status}`); return false; };
  };
  await connected(client);
  await until(() => quotes.current !== null, 'the first quote arrives');
  assert.deepEqual(sentWhile, ['hello while connecting', 'get_quote while connecting']);
});

test('a quote asked with the hello of an expired session is good for the new one', async (t) => {
  const server = await startServer();
  const client = makeClient(server, { userId: 'ana', sessionId: 'expired-long-ago' });
  t.after(() => { client.connection.close(); return server.srv.stop(); });
  const quotes = new QuoteKeeper(client.connection, 10, server.clock);
  let sessionLost = false;
  client.connection.on('welcome', (welcome) => { sessionLost = welcome.sessionLost; });
  await connected(client);
  await until(() => quotes.current !== null, 'the quote arrives');

  assert.ok(sessionLost);
  const { round } = await client.connection.request('place_round', { bet: 10, pick: 'heads', quoteId: quotes.current!.quoteId });
  assert.equal(round.bet, 10);
});
