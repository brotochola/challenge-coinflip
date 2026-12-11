import { Emitter } from '../Emitter.ts';
import { realClock } from '../Clock.ts';
import type { Cancel, Clock } from '../Clock.ts';
import { ReplyTimeout } from '../net/ServerConnection.ts';
import type { ServerConnection } from '../net/ServerConnection.ts';
import type { Quote, Round } from '../net/protocol.ts';

/** Waits for the player to stop changing the bet, so a run of taps on "+" asks for one quote. */
const BET_SETTLE_MS = 120;
/**
 * Quotes last 30 seconds. `expiresAt` is a time on the server's clock and the phone's clock can be
 * wrong, so the renewal counts from the moment the quote arrived, with room to spare.
 */
const RENEW_AFTER_MS = 20_000;
const RETRY_AFTER_MS = 1_000;

/**
 * Keeps a valid quote for the current bet: asks when the bet changes, renews it before it expires
 * and applies the changes the server pushes.
 *
 * `current` is always exactly what the server said, and null while there is nothing to show. The
 * client never works out a multiplier.
 */
export class QuoteKeeper<TRound extends Round> extends Emitter<{ change: Quote | null }> {
  private readonly _connection: ServerConnection<TRound>;
  private readonly _clock: Clock;
  private _bet: number;
  private _current: Quote | null = null;
  /** The request whose answer we want. An older one can still arrive, for a bet the player left behind. */
  private _request: Promise<Quote> | null = null;
  private _cancelTimer: Cancel = () => {};

  constructor(connection: ServerConnection<TRound>, bet: number, clock: Clock = realClock) {
    super();
    this._connection = connection;
    this._clock = clock;
    this._bet = bet;
    // On every new socket, right behind the hello: while we were away, the server's pushes were lost.
    connection.on('greeting', () => this.renew());
    connection.on('welcome', ({ sessionLost }) => {
      // Quotes belong to a session. The one asked with the hello is already for the new session.
      if (sessionLost) this._setCurrent(null);
    });
    connection.on('push', (push) => {
      if (push.type !== 'quote_changed') return;
      // The server announces every bet quoted lately, not only the one on screen.
      if (this._current === null || push.bet !== this._bet) return;
      this._setCurrent({ ...this._current, quoteId: push.quoteId, multiplier: push.multiplier });
    });
  }

  get bet(): number {
    return this._bet;
  }

  get current(): Quote | null {
    return this._current;
  }

  setBet(bet: number): void {
    if (bet === this._bet) return;
    this._bet = bet;
    this._request = null;
    this._setCurrent(null);
    this._askIn(BET_SETTLE_MS);
  }

  /**
   * The quote to bet with. If a renewal is on its way it waits for it, because asking again for the
   * same bet has already invalidated the quote on screen.
   */
  take(): Promise<Quote> {
    this._cancelTimer();
    if (this._request !== null) return this._request;
    if (this._current !== null) return Promise.resolve(this._current);
    return this._ask();
  }

  /** Asks for a new quote. The one on screen stays until the answer arrives. */
  renew(): void {
    this._ask().catch(() => {});
  }

  private _askIn(ms: number): void {
    this._cancelTimer();
    this._cancelTimer = this._clock.schedule(ms, () => this.renew());
  }

  private _ask(): Promise<Quote> {
    this._cancelTimer();
    const request: Promise<Quote> = this._connection.request('get_quote', { bet: this._bet }).then(
      (quote) => {
        if (this._request === request) {
          this._request = null;
          this._setCurrent(quote);
          this._askIn(RENEW_AFTER_MS);
        }
        return quote;
      },
      (error: unknown) => {
        if (this._request === request) {
          this._request = null;
          // Without a connection there is nothing to retry: the next welcome asks again.
          if (error instanceof ReplyTimeout) this._askIn(RETRY_AFTER_MS);
        }
        throw error;
      },
    );
    this._request = request;
    return request;
  }

  private _setCurrent(quote: Quote | null): void {
    this._current = quote;
    this.emit('change', quote);
  }
}
