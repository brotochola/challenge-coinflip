import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { ConnectionLost, ReplyTimeout, ServerError } from '../src/framework/net/ServerConnection.ts';
import type { ConnectionEvents } from '../src/framework/net/ServerConnection.ts';
import type { CoinRound } from '../src/coinflip/CoinRound.ts';
import type { FaultConfig } from '../../src/config.ts';
import { connected, letPass, makeClient, startServer, until, whileTimePasses } from './helpers.ts';
import type { TestClient } from './helpers.ts';

type Welcome = ConnectionEvents<CoinRound>['welcome'];

async function setUp(t: TestContext, faults: Partial<FaultConfig> = {}) {
  const server = await startServer(faults);
  t.after(() => server.srv.stop());
  const client = (session?: TestClient['session']) => {
    const made = makeClient(server, session);
    t.after(() => made.connection.close());
    return made;
  };
  return { server, client };
}

const replayed = (logs: string[], type: string) => logs.some((line) => line.includes('"replayed":true') && line.includes(`"type":"${type}"`));

test('connects, reports the balance and remembers the session', async (t) => {
  const { client } = await setUp(t);
  const ana = client();
  const welcomes: Welcome[] = [];
  ana.connection.on('welcome', (welcome) => welcomes.push(welcome));
  await connected(ana);

  assert.equal(welcomes.length, 1);
  assert.equal(welcomes[0]!.balance, 1000);
  assert.equal(welcomes[0]!.sessionLost, false);
  assert.equal(ana.session.sessionId, welcomes[0]!.sessionId);
  assert.deepEqual(ana.statuses, ['connecting', 'ready']);
});

test('matches every reply to its request, and turns an error reply into a ServerError', async (t) => {
  const { client } = await setUp(t);
  const ana = client();
  await connected(ana);

  const [small, large, balance] = await Promise.all([
    ana.connection.request('get_quote', { bet: 10 }),
    ana.connection.request('get_quote', { bet: 1000 }),
    ana.connection.request('get_balance', {}),
  ]);
  assert.deepEqual([small.bet, large.bet, balance.balance], [10, 1000, 1000]);
  await assert.rejects(ana.connection.request('get_quote', { bet: 0 }), (error) => error instanceof ServerError && error.code === 'INVALID_BET');
});

test('ignores a reply that arrives twice', async (t) => {
  const { client } = await setUp(t, { duplicate: { probability: 1 } });
  const ana = client();
  let welcomes = 0;
  ana.connection.on('welcome', () => { welcomes += 1; });
  await connected(ana);

  await ana.connection.request('get_balance', {});
  await until(() => ana.socket().received.filter((frame) => frame['type'] === 'balance').length === 2, 'the repeated reply arrives');
  assert.equal(welcomes, 1);
  assert.equal(ana.connection.status, 'ready');
});

test('a lost reply is reported as such, and the connection stays up', async (t) => {
  const { server, client } = await setUp(t);
  const ana = client();
  await connected(ana);
  ana.socket().loseIncoming = (frame) => frame['type'] === 'quote';

  const quote = ana.connection.request('get_quote', { bet: 10 });
  quote.catch(() => {});
  await server.waitForLog((line) => line['type'] === 'quote');
  server.clock.advance(4_000);
  await assert.rejects(quote, ReplyTimeout);
  assert.equal((await ana.connection.request('get_balance', {})).balance, 1000);
});

test('when the server drops the socket, it reconnects to the same session', async (t) => {
  const { server, client } = await setUp(t, { socketDrop: { intervalMs: 1_000, jitterMs: 0 } });
  const ana = client();
  await connected(ana);
  const { sessionId } = ana.session;

  server.clock.advance(1_000);
  await until(() => ana.connection.status === 'reconnecting', 'the drop is noticed');
  await assert.rejects(ana.connection.request('get_balance', {}), ConnectionLost);
  server.clock.advance(400);
  await until(() => ana.connection.status === 'ready', 'it reconnects');

  assert.equal(ana.session.sessionId, sessionId);
  assert.equal(ana.sockets.length, 2);
});

test('a request with no answer is rejected when the connection drops', async (t) => {
  const { client } = await setUp(t);
  const ana = client();
  await connected(ana);
  ana.socket().loseIncoming = () => true;

  const balance = ana.connection.request('get_balance', {});
  ana.connection.reconnect();
  await assert.rejects(balance, ConnectionLost);
});

test('notices a connection that died without closing', async (t) => {
  const { server, client } = await setUp(t);
  const ana = client();
  await connected(ana);
  const deadSocket = ana.socket();
  deadSocket.loseIncoming = () => true;

  server.clock.advance(10_000);
  assert.equal(deadSocket.sent.at(-1)!['type'], 'ping');
  assert.equal(ana.connection.status, 'ready');
  server.clock.advance(5_000);
  assert.equal(ana.connection.status, 'reconnecting');
  server.clock.advance(400);
  await until(() => ana.connection.status === 'ready', 'it reconnects');
});

test('notices much sooner a connection that dies while a reply is awaited', async (t) => {
  const { server, client } = await setUp(t);
  const ana = client();
  await connected(ana);
  const deadSocket = ana.socket();
  deadSocket.loseIncoming = () => true;

  ana.connection.request('get_balance', {}).catch(() => {});
  server.clock.advance(1_500);
  assert.equal(deadSocket.sent.at(-1)!['type'], 'ping');
  server.clock.advance(2_900);
  assert.equal(ana.connection.status, 'ready');
  server.clock.advance(100);
  assert.equal(ana.connection.status, 'reconnecting');
  server.clock.advance(400);
  await until(() => ana.connection.status === 'ready', 'it reconnects');
});

test('a reply the server holds for 2 s does not look like a dead connection', async (t) => {
  const { server, client } = await setUp(t, { latency: { probability: 1, delayMs: 2_000 } });
  const ana = client();
  const ready = new Promise<void>((resolve) => ana.connection.on('status', (status) => { if (status === 'ready') resolve(); }));
  ana.connection.connect();
  await whileTimePasses(server, ready);

  for (let request = 0; request < 5; request += 1) {
    assert.equal((await whileTimePasses(server, ana.connection.request('get_balance', {}))).balance, 1000);
  }
  await letPass(server, 5);
  assert.equal(ana.sockets.length, 1);
  assert.ok(!ana.statuses.includes('reconnecting'));
  assert.ok(ana.socket().sent.some((frame) => frame['type'] === 'ping'), 'the silence was checked with a ping');
});

test('an idle connection that answers its pings stays open', async (t) => {
  const { server, client } = await setUp(t);
  const ana = client();
  await connected(ana);
  for (let pings = 1; pings <= 6; pings += 1) {
    server.clock.advance(10_000);
    await until(() => ana.socket().received.filter((frame) => frame['type'] === 'pong').length === pings, 'the pong arrives');
  }
  assert.equal(ana.sockets.length, 1);
});

test('a second tab takes the game, and the first one does not fight for it', async (t) => {
  const { server, client } = await setUp(t);
  const first = client();
  await connected(first);
  const second = client({ ...first.session });
  await connected(second);

  await until(() => first.connection.status === 'replaced', 'the first tab is told');
  await letPass(server, 20);
  first.connection.reconnect();
  first.connection.checkNow();
  assert.equal(first.sockets.length, 1);

  first.connection.takeOver();
  await until(() => first.connection.status === 'ready', 'the first tab has the game back');
  await until(() => second.connection.status === 'replaced', 'the second tab is told');
});

test('starting over brings a new session with a new balance, and does not call it a lost one', async (t) => {
  const { server, client } = await setUp(t);
  const ana = client();
  const welcomes: Welcome[] = [];
  ana.connection.on('welcome', (welcome) => welcomes.push(welcome));
  await connected(ana);
  const quote = await ana.connection.request('get_quote', { bet: 1000 });
  await ana.connection.request('place_round', { pick: 'heads', bet: 1000, quoteId: quote.quoteId });

  ana.connection.startOver();
  await server.waitForLog((line) => line['type'] === 'close');
  await letPass(server, 1);
  await until(() => welcomes.length === 2, 'the new session starts');
  assert.notEqual(welcomes[1]!.sessionId, welcomes[0]!.sessionId);
  assert.equal(welcomes[1]!.balance, 1000);
  assert.equal(welcomes[1]!.openRound, null);
  assert.equal(welcomes[1]!.sessionLost, false);
});

test('after a reload, a reply meant for the previous page is not taken for a new one', async (t) => {
  const { server, client } = await setUp(t, { latency: { probability: 1, delayMs: 2000 } });
  const before = client();
  before.connection.connect();
  await server.waitForLog((line) => line['type'] === 'hello');
  server.clock.advance(2_000);
  await until(() => before.connection.status === 'ready', 'the first page is connected');
  before.connection.request('get_quote', { bet: 10 }).catch(() => {});
  await server.waitForLog((line) => line['type'] === 'get_quote');
  before.connection.close();
  await server.waitForLog((line) => line['type'] === 'close');

  const after = client(before.session);
  after.connection.connect();
  await server.waitForLog((line) => line['type'] === 'hello');
  server.clock.advance(2_000);
  await until(() => after.connection.status === 'ready', 'the reloaded page is connected');
  await until(() => replayed(server.logs, 'quote'), 'the server re-sends the old quote');

  const balance = after.connection.request('get_balance', {});
  await server.waitForLog((line) => line['type'] === 'get_balance');
  server.clock.advance(2_000);
  assert.equal((await balance).balance, 1000);
  const oldIds = before.socket().sent.map((frame) => frame['reqId']);
  assert.ok(after.socket().sent.every((frame) => !oldIds.includes(frame['reqId'])));
});

test('says so when the session expired and the server started a new one', async (t) => {
  const { server, client } = await setUp(t);
  const before = client();
  await connected(before);
  before.connection.close();
  await server.waitForLog((line) => line['type'] === 'close');
  server.clock.advance(30 * 60_000);

  const after = client(before.session);
  let welcome: Welcome | null = null;
  after.connection.on('welcome', (received) => { welcome = received; });
  await connected(after);
  assert.equal(welcome!.sessionLost, true);
});
