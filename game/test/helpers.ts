import { startTestServer } from '../../test/helpers.ts';
import type { TestServer } from '../../test/helpers.ts';
import { loadFixture } from '../../src/config.ts';
import type { FaultConfig, Fixture } from '../../src/config.ts';
import { isCoinRound } from '../src/coinflip/CoinRound.ts';
import type { CoinRound } from '../src/coinflip/CoinRound.ts';
import { ServerConnection } from '../src/framework/net/ServerConnection.ts';
import type { ConnectionStatus, Socket } from '../src/framework/net/ServerConnection.ts';
import type { SessionStore } from '../src/framework/net/SessionStore.ts';

type Frame = Record<string, unknown>;

/** The real server, with no faults except the ones the test asks for, on a clock the test moves. */
export function startServer(faults: Partial<FaultConfig> = {}, seed?: string): Promise<TestServer> {
  const none: FaultConfig = {
    latency: { probability: 0, delayMs: 2000 },
    internalError: { probability: 0 },
    socketDrop: { intervalMs: 3_600_000, jitterMs: 0 },
    tierShift: { probabilityPerMinute: 0, delta: 0.05 },
    duplicate: { probability: 0 },
  };
  const fixture: Fixture = { ...loadFixture('fixtures/default.json'), faults: { ...none, ...faults } };
  return startTestServer({ fixture, faults: true, ...(seed === undefined ? {} : { seed }) });
}

/** A real socket with a switch in the middle, to lose messages the way a bad network does. */
export class LossySocket implements Socket {
  onopen: Socket['onopen'] = null;
  onmessage: Socket['onmessage'] = null;
  onclose: Socket['onclose'] = null;
  /** Return true to lose a message on its way to the client. */
  loseIncoming: (frame: Frame) => boolean = () => false;
  /** Return true to lose a message on its way to the server. */
  loseOutgoing: (frame: Frame) => boolean = () => false;
  readonly sent: Frame[] = [];
  readonly received: Frame[] = [];
  private readonly _socket: WebSocket;

  constructor(url: string) {
    this._socket = new WebSocket(url);
    this._socket.onopen = (event) => this.onopen?.call(this._socket, event);
    this._socket.onclose = (event) => this.onclose?.call(this._socket, event);
    this._socket.onmessage = (event) => {
      const frame = JSON.parse(String(event.data)) as Frame;
      if (this.loseIncoming(frame)) return;
      this.received.push(frame);
      this.onmessage?.call(this._socket, event);
    };
  }

  send(data: string): void {
    const frame = JSON.parse(data) as Frame;
    this.sent.push(frame);
    if (!this.loseOutgoing(frame)) this._socket.send(data);
  }

  close(): void {
    this._socket.close();
  }
}

export type TestClient = {
  connection: ServerConnection<CoinRound>;
  session: SessionStore;
  /** Every socket the client opened, oldest first. */
  sockets: LossySocket[];
  statuses: ConnectionStatus[];
  socket: () => LossySocket;
  /** Runs on every new socket before it is used, to break it from the start. */
  prepareSocket: (socket: LossySocket) => void;
};

/** Reusing another client's session is what a page reload does. */
export function makeClient(server: TestServer, session: SessionStore = { userId: 'ana', sessionId: null }): TestClient {
  const sockets: LossySocket[] = [];
  const statuses: ConnectionStatus[] = [];
  const connection = new ServerConnection<CoinRound>({
    url: server.url('/games/coinflip'),
    clientVersion: 'test',
    session,
    isRound: isCoinRound,
    clock: server.clock,
    openSocket: (url) => {
      const socket = new LossySocket(url);
      client.prepareSocket(socket);
      sockets.push(socket);
      return socket;
    },
  });
  connection.on('status', (status) => statuses.push(status));
  const client: TestClient = { connection, session, sockets, statuses, socket: () => sockets.at(-1)!, prepareSocket: () => {} };
  return client;
}

/** Resolves when the condition holds. Messages travel over a real socket, so they need real time. */
export async function until(condition: () => boolean, what: string): Promise<void> {
  const limit = Date.now() + 3_000;
  while (!condition()) {
    if (Date.now() > limit) throw new Error(`timed out waiting until ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

export async function connected(client: TestClient): Promise<void> {
  client.connection.connect();
  await until(() => client.connection.status === 'ready', 'the client is connected');
}

/**
 * Moves the clock the way time really passes: second by second, with room for messages to travel in between.
 * One big jump would look like a dead connection, because no pong could arrive during it.
 */
export async function letPass(server: TestServer, seconds: number): Promise<void> {
  for (let passed = 0; passed < seconds; passed += 1) {
    server.clock.advance(1_000);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Keeps time moving until the promise settles, as it does outside a test. */
export async function whileTimePasses<T>(server: TestServer, promise: Promise<T>, stepMs = 250): Promise<T> {
  let settled = false;
  promise.then(() => { settled = true; }, () => { settled = true; });
  const limit = Date.now() + 10_000;
  while (!settled) {
    if (Date.now() > limit) throw new Error('still waiting after ten real seconds');
    await new Promise((resolve) => setTimeout(resolve, 2));
    server.clock.advance(stepMs);
  }
  return promise;
}
