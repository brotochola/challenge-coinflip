import { Emitter } from '../Emitter.ts';
import { realClock } from '../Clock.ts';
import type { Cancel, Clock } from '../Clock.ts';
import { randomId } from '../randomId.ts';
import { decodeMessage, REPLY_TYPE } from './protocol.ts';
import type { ErrorCode, Push, Replies, Requests, RequestType, Round, RoundGuard, Welcome } from './protocol.ts';
import type { SessionStore } from './SessionStore.ts';

/** The server can hold a reply for two seconds, so every limit here is well above that. */
const REPLY_TIMEOUT_MS = 4_000;
/** From opening the socket to receiving welcome. */
const CONNECT_TIMEOUT_MS = 8_000;
const PING_AFTER_SILENCE_MS = 10_000;
const DEAD_AFTER_PING_MS = 5_000;
/**
 * While a request waits for its reply, silence is suspicious much sooner: a player is looking at a coin in
 * the air. A ping that goes behind a reply the server holds for 2 s still arrives within the 3 s.
 */
const PING_WHILE_WAITING_MS = 1_500;
const DEAD_WHILE_WAITING_MS = 3_000;
const RETRY_DELAYS_MS = [300, 600, 1_200, 2_400, 5_000];

/** Close codes after which connecting again would fail the same way. */
const CLOSE_MISSING_USER = 4001;
const CLOSE_UNKNOWN_GAME = 4004;
const CLOSE_SESSION_REPLACED = 4009;

export type ConnectionStatus =
  | 'closed'
  | 'connecting'
  | 'ready'
  | 'reconnecting'
  /** The same player opened the game somewhere else. Only takeOver() leaves this state. */
  | 'replaced'
  /** The server does not know this game or this player. Retrying would not help. */
  | 'rejected';

/** The server answered, and the answer was an error. */
export class ServerError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(`${code}: ${message}`);
    this.code = code;
  }
}

/** No answer in time. The server may or may not have processed the request. */
export class ReplyTimeout extends Error {}

/** The socket went away before the answer. The server may or may not have processed the request. */
export class ConnectionLost extends Error {}

export type ConnectionEvents<TRound> = {
  status: ConnectionStatus;
  /**
   * The hello of a new socket is on its way. A request sent now goes right behind it: the server answers in
   * order, in the session the welcome will name, so it does not have to wait for the welcome.
   */
  greeting: void;
  /** Sent after every connection. `sessionLost`: we asked to resume a session and got a new one. */
  welcome: Welcome<TRound> & { sessionLost: boolean };
  push: Push;
};

/** The part of WebSocket this class uses, so a test can stand in the middle and lose messages. */
export type Socket = Pick<WebSocket, 'send' | 'close' | 'onopen' | 'onmessage' | 'onclose'>;

export type ConnectionOptions<TRound extends Round> = {
  /** Without the query, for example ws://host/games/coinflip */
  url: string;
  clientVersion: string;
  session: SessionStore;
  isRound: RoundGuard<TRound>;
  clock?: Clock;
  openSocket?: (url: string) => Socket;
};

type Pending = {
  replyType: string;
  onReply: (body: never) => void;
  onError: (error: Error) => void;
  cancelTimeout: Cancel;
};

/**
 * One player's socket to the game server: it sends requests, matches each reply to its request,
 * notices when the connection is dead, and reconnects to the same session.
 *
 * It knows nothing about bets. What to do about a request that got no answer is the caller's
 * decision, because only the caller knows whether repeating it is safe.
 */
export class ServerConnection<TRound extends Round> extends Emitter<ConnectionEvents<TRound>> {
  private readonly _options: ConnectionOptions<TRound>;
  private readonly _clock: Clock;
  private _status: ConnectionStatus = 'closed';
  private _socket: Socket | null = null;
  private readonly _pending = new Map<string, Pending>();
  /**
   * New on every page load. After a reload the server re-sends replies to the previous page's
   * requests, and a counter starting from 1 again would match them to the wrong request.
   */
  private readonly _requestPrefix = randomId();
  private _requestCount = 0;
  private _failedAttempts = 0;
  private _cancelRetry: Cancel | null = null;
  private _cancelConnectTimeout: Cancel = () => {};
  private _cancelHeartbeat: Cancel = () => {};
  /** listening: something arrived less than 1.5 s ago. resting: nothing to wait for. pinged: a ping is out. */
  private _heartbeat: 'listening' | 'resting' | 'pinged' = 'listening';
  /** From the hello of this socket until it is dropped. */
  private _greeted = false;

  constructor(options: ConnectionOptions<TRound>) {
    super();
    this._options = options;
    this._clock = options.clock ?? realClock;
  }

  get status(): ConnectionStatus {
    return this._status;
  }

  connect(): void {
    if (this._status !== 'closed') return;
    this._setStatus('connecting');
    this._open();
  }

  close(): void {
    this._dropSocket();
    this._setStatus('closed');
  }

  /** Brings the game back to this tab after another one took it. */
  takeOver(): void {
    if (this._status !== 'replaced') return;
    this._setStatus('connecting');
    this._open();
  }

  /**
   * Leaves this session for a new one, with a new balance. The pause before connecting again matters: if
   * the old socket is still open when the new one arrives, the server hands over the old session.
   */
  startOver(): void {
    this._options.session.sessionId = null;
    this.reconnect();
  }

  /** Gives up on the current socket and opens another one for the same session. */
  reconnect(): void {
    // A tab that was replaced, rejected or closed on purpose stays that way.
    if (!['connecting', 'ready', 'reconnecting'].includes(this._status)) return;
    this._dropSocket();
    this._setStatus('reconnecting');
    const delay = RETRY_DELAYS_MS[Math.min(this._failedAttempts, RETRY_DELAYS_MS.length - 1)]!;
    this._failedAttempts += 1;
    // Spread out, so that a server coming back does not get every player in the same instant.
    const spread = 0.8 + Math.random() * 0.4;
    this._cancelRetry = this._clock.schedule(delay * spread, () => this._open());
  }

  /**
   * Finds out now whether the connection works, instead of at the next ping. For the moments when it
   * has probably died: the phone was unlocked, or it changed networks.
   */
  checkNow(): void {
    if (this._cancelRetry !== null) {
      this._open();
    } else if (this._status === 'ready') {
      this._cancelHeartbeat();
      this._ping(DEAD_AFTER_PING_MS);
    }
  }

  /** Rejects with ServerError, ReplyTimeout or ConnectionLost. */
  request<K extends Exclude<RequestType, 'hello' | 'ping'>>(type: K, body: Requests[K]): Promise<Replies<TRound>[K]> {
    return new Promise((resolve, reject) => {
      if (this._status !== 'ready' && !this._greeted) reject(new ConnectionLost(`${type}: not connected`));
      else this._ask(type, body, resolve, reject);
    });
  }

  private _open(): void {
    this._cancelRetry?.();
    this._cancelRetry = null;
    this._cancelConnectTimeout = this._clock.schedule(CONNECT_TIMEOUT_MS, () => this.reconnect());

    const socket = this._options.openSocket?.(this._url()) ?? new WebSocket(this._url());
    this._socket = socket;
    socket.onopen = () => {
      const hello = { clientVersion: this._options.clientVersion };
      this._ask('hello', hello, (welcome) => this._onWelcome(welcome), () => this.reconnect());
      this._greeted = true;
      this.emit('greeting', undefined);
    };
    socket.onmessage = (event) => this._onMessage(String(event.data));
    socket.onclose = (event) => this._onClose(event.code);
  }

  private _url(): string {
    const { url, session } = this._options;
    const query = new URLSearchParams({ userId: session.userId });
    if (session.sessionId !== null) query.set('sessionId', session.sessionId);
    return `${url}?${query}`;
  }

  private _ask<K extends RequestType>(
    type: K,
    body: Requests[K],
    onReply: (body: Replies<TRound>[K]) => void,
    onError: (error: Error) => void,
  ): void {
    const reqId = this._nextRequestId();
    const cancelTimeout = this._clock.schedule(REPLY_TIMEOUT_MS, () => {
      this._pending.delete(reqId);
      onError(new ReplyTimeout(`${type}: no reply in ${REPLY_TIMEOUT_MS} ms`));
    });
    this._pending.set(reqId, { replyType: REPLY_TYPE[type], onReply, onError, cancelTimeout });
    this._send(reqId, type, body);
    // Silence now counts from this request. Listening or pinged, the clock that runs is already shorter.
    if (this._heartbeat === 'resting') this._waitForSilence();
  }

  private _nextRequestId(): string {
    this._requestCount += 1;
    return `${this._requestPrefix}-${this._requestCount}`;
  }

  private _send(reqId: string, type: RequestType, body: Requests[RequestType]): void {
    this._socket?.send(JSON.stringify({ ...body, reqId, type }));
  }

  private _onWelcome(welcome: Welcome<TRound>): void {
    const { session } = this._options;
    const askedFor = session.sessionId;
    const resumed = welcome.resumed ?? welcome.sessionId === askedFor;
    session.sessionId = welcome.sessionId;
    this._cancelConnectTimeout();
    this._failedAttempts = 0;
    this._setStatus('ready');
    this._waitForSilence();
    this.emit('welcome', { ...welcome, sessionLost: askedFor !== null && !resumed });
  }

  private _onMessage(text: string): void {
    // Whatever arrived, the connection is alive.
    this._waitForSilence();

    const incoming = decodeMessage(text, this._options.isRound);
    if (incoming === null) return;
    if (incoming.kind === 'push') {
      if (incoming.push.type === 'session_replaced') this._onReplaced();
      else this.emit('push', incoming.push);
      return;
    }
    // Not pending: the server sent it twice, it answered too late, or it is for a page we reloaded.
    const pending = this._pending.get(incoming.reqId);
    if (pending === undefined) return;
    if (incoming.kind === 'reply' && incoming.type !== pending.replyType) return;

    this._pending.delete(incoming.reqId);
    pending.cancelTimeout();
    if (incoming.kind === 'error') pending.onError(new ServerError(incoming.code, incoming.message));
    else pending.onReply(incoming.body as never);
  }

  private _onClose(code: number): void {
    if (code === CLOSE_SESSION_REPLACED) {
      this._onReplaced();
    } else if (code === CLOSE_MISSING_USER || code === CLOSE_UNKNOWN_GAME) {
      this._dropSocket();
      this._setStatus('rejected');
    } else {
      this.reconnect();
    }
  }

  /** Reconnecting here would take the game from the other tab, which would take it back, forever. */
  private _onReplaced(): void {
    this._dropSocket();
    this._setStatus('replaced');
  }

  private _waitForSilence(): void {
    if (this._status !== 'ready') return;
    this._cancelHeartbeat();
    this._heartbeat = 'listening';
    this._cancelHeartbeat = this._clock.schedule(PING_WHILE_WAITING_MS, () => {
      if (this._pending.size > 0) this._ping(DEAD_WHILE_WAITING_MS);
      else this._rest();
    });
  }

  /** Nothing is awaited: the slow heartbeat, unless a request goes out before it beats. */
  private _rest(): void {
    this._heartbeat = 'resting';
    this._cancelHeartbeat = this._clock.schedule(PING_AFTER_SILENCE_MS - PING_WHILE_WAITING_MS, () => this._ping(DEAD_AFTER_PING_MS));
  }

  /** Anything that arrives before the limit calls off the reconnection. */
  private _ping(deadAfterMs: number): void {
    this._heartbeat = 'pinged';
    this._send(this._nextRequestId(), 'ping', {});
    this._cancelHeartbeat = this._clock.schedule(deadAfterMs, () => this.reconnect());
  }

  /**
   * Stops listening before closing: on a dead network the browser can take a long time to report the
   * close, and by then there is a new socket in use.
   */
  private _dropSocket(): void {
    this._cancelRetry?.();
    this._cancelRetry = null;
    this._cancelConnectTimeout();
    this._cancelHeartbeat();
    const socket = this._socket;
    this._socket = null;
    this._greeted = false;
    if (socket !== null) {
      socket.onopen = socket.onmessage = socket.onclose = null;
      socket.close();
    }
    const unanswered = [...this._pending.values()];
    this._pending.clear();
    for (const { cancelTimeout, onError, replyType } of unanswered) {
      cancelTimeout();
      // The hello of this socket has nobody waiting for it: whoever dropped the socket decides what comes next.
      if (replyType !== REPLY_TYPE.hello) onError(new ConnectionLost('the connection was lost before the reply'));
    }
  }

  private _setStatus(status: ConnectionStatus): void {
    if (this._status === status) return;
    this._status = status;
    this.emit('status', status);
  }
}
