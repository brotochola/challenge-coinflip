import { Emitter } from '../Emitter.ts';
import { realClock } from '../Clock.ts';
import type { Clock } from '../Clock.ts';
import { ReplyTimeout, ServerError } from '../net/ServerConnection.ts';
import type { ServerConnection } from '../net/ServerConnection.ts';
import type { Round } from '../net/protocol.ts';
import type { QuoteKeeper } from './QuoteKeeper.ts';

/** The first try and one retry. INTERNAL hits 1 bet in 15, so the player sees it about once in 225. */
const MAX_TRIES = 2;
const RETRY_DELAY_MS = 300;
/** After this long without an answer, betting again is the player's decision, not ours. */
const RETRY_WINDOW_MS = 10_000;

/** The states of the brief's diagram, plus `connecting` for before the first welcome. */
export type FlowState =
  | 'connecting'
  | 'idle'
  | 'requesting'
  | 'recovering'
  | 'presenting'
  | 'acknowledging'
  | 'settled';

export type PlayOutcome<TRound> =
  /** The server decided. `quotedMultiplier` is what the player saw; `round.multiplier` is what counts. */
  | { kind: 'round'; round: TRound; quotedMultiplier: number }
  /** The server confirmed that there is no round, so nothing was charged. */
  | { kind: 'not-placed'; reason: 'server' | 'balance' | 'bet' }
  /** The quote expired and the new one is different: the player has to agree to it. Nothing was charged. */
  | { kind: 'multiplier-changed'; from: number; to: number }
  /** The server started a new session and no longer knows about this bet. */
  | { kind: 'session-lost' }
  /** Another tab took the game. If the bet went in, that tab has the round. */
  | { kind: 'interrupted' };

export type FlowEvents<TRound> = {
  state: FlowState;
  /** Always a number the server sent. */
  balance: number;
  /** The server has a round this page did not start, usually because of a reload. Present it, then settle it. */
  openRound: TRound;
};

type OpenRoundAnswer<TRound> = { round: TRound | null } | 'session-lost' | 'interrupted';

/**
 * One bet, from the tap on Flip until the server closes the round.
 *
 * The rule behind every branch: a bet with no answer may have been taken. So before betting again,
 * or telling the player anything about their money, it asks the server whether there is a round.
 */
export class RoundFlow<TRound extends Round, TChoice extends Record<string, unknown>> extends Emitter<FlowEvents<TRound>> {
  private readonly _connection: ServerConnection<TRound>;
  private readonly _quotes: QuoteKeeper<TRound>;
  private readonly _clock: Clock;
  private _state: FlowState = 'connecting';
  private _balance = 0;
  private _sessionsLost = 0;

  constructor(connection: ServerConnection<TRound>, quotes: QuoteKeeper<TRound>, clock: Clock = realClock) {
    super();
    this._connection = connection;
    this._quotes = quotes;
    this._clock = clock;
    connection.on('welcome', ({ balance, openRound, sessionLost }) => {
      if (sessionLost) this._sessionsLost += 1;
      this._setBalance(balance);
      // In any other state, whoever is waiting for this welcome decides what to do with its round.
      if (this._state === 'connecting' || this._state === 'idle' || this._state === 'settled') this._resume(openRound);
    });
    connection.on('push', (push) => {
      if (push.type === 'balance_changed') this._setBalance(push.balance);
    });
    connection.on('status', (status) => {
      if (status === 'replaced' && (this._state === 'idle' || this._state === 'settled')) this._setState('connecting');
    });
  }

  get state(): FlowState {
    return this._state;
  }

  get balance(): number {
    return this._balance;
  }

  /** False without a quote on screen: nobody bets on a multiplier they have not seen. */
  get canPlay(): boolean {
    return (this._state === 'idle' || this._state === 'settled')
      && this._connection.status === 'ready'
      && this._quotes.current !== null;
  }

  /** Places the bet. `choice` is what the game adds to it, such as heads or tails. */
  async play(choice: TChoice): Promise<PlayOutcome<TRound>> {
    if (!this.canPlay) throw new Error(`cannot play while ${this._state} and ${this._connection.status}`);
    this._setState('requesting');
    const outcome = await this._place(choice, this._quotes.current!.multiplier);
    if (outcome.kind === 'round') this._setState('presenting');
    else this._setState(outcome.kind === 'interrupted' ? 'connecting' : 'idle');
    // A bet uses up its quote. Asking now means the next flip does not have to wait for one.
    if (outcome.kind !== 'interrupted') this._quotes.renew();
    return outcome;
  }

  /** Tells the server the player has seen the round. Only then does it pay, so this insists until it is done. */
  async settle(round: TRound): Promise<void> {
    for (;;) {
      this._setState('acknowledging');
      try {
        const { balance } = await this._connection.request('ack_round', { roundId: round.id });
        this._setBalance(balance);
        break;
      } catch {
        // INTERNAL can mean "it failed" or "that round is already closed". Asking is the only way to know.
        const answer = await this._askForOpenRound(this._sessionsLost);
        if (answer === 'interrupted') return this._setState('connecting');
        if (answer === 'session-lost' || answer.round?.id !== round.id) {
          await this._refreshBalance();
          break;
        }
        await this._wait(RETRY_DELAY_MS);
      }
    }
    this._setState('settled');
  }

  private async _place(choice: TChoice, quotedMultiplier: number): Promise<PlayOutcome<TRound>> {
    const sessionsLost = this._sessionsLost;
    let withinWindow = true;
    const cancelWindow = this._clock.schedule(RETRY_WINDOW_MS, () => { withinWindow = false; });
    try {
      for (let tries = 1; ;) {
        try {
          const quote = await this._quotes.take();
          if (quote.multiplier !== quotedMultiplier) {
            return { kind: 'multiplier-changed', from: quotedMultiplier, to: quote.multiplier };
          }
          const bet = { ...choice, bet: quote.bet, quoteId: quote.quoteId };
          const { round } = await this._connection.request('place_round', bet);
          return { kind: 'round', round, quotedMultiplier };
        } catch (error) {
          const code = error instanceof ServerError ? error.code : null;
          if (code === 'INSUFFICIENT_BALANCE') return { kind: 'not-placed', reason: 'balance' };
          if (code === 'INVALID_BET') return { kind: 'not-placed', reason: 'bet' };
          if (code === 'QUOTE_EXPIRED') {
            this._quotes.renew();
          } else if (code !== 'INTERNAL') {
            // No answer, or ROUND_OPEN: there may be a round, and then it is the player's to see.
            const answer = await this._askForOpenRound(sessionsLost);
            if (answer === 'session-lost' || answer === 'interrupted') return { kind: answer };
            if (answer.round !== null) return { kind: 'round', round: answer.round, quotedMultiplier };
            this._setState('requesting');
          }
          if (tries === MAX_TRIES || !withinWindow) return { kind: 'not-placed', reason: 'server' };
          tries += 1;
          await this._wait(RETRY_DELAY_MS);
        }
      }
    } finally {
      cancelWindow();
    }
  }

  /**
   * Is there an open round? Keeps trying until the server gives a clear answer.
   *
   * This is also how a lost reply is told from a slow one. The server answers in order, so once this
   * question is answered, a reply that has not arrived by then is not coming. And if this question
   * gets no answer either, the connection is dead.
   */
  private async _askForOpenRound(sessionsLost: number): Promise<OpenRoundAnswer<TRound>> {
    this._setState('recovering');
    for (;;) {
      let round: TRound | null;
      if (this._connection.status === 'ready') {
        try {
          ({ round } = await this._connection.request('get_open_round', {}));
        } catch (error) {
          if (error instanceof ReplyTimeout) this._connection.reconnect();
          else if (error instanceof ServerError) await this._wait(RETRY_DELAY_MS);
          continue;
        }
      } else {
        const welcome = await this._nextWelcome();
        if (welcome === null) return 'interrupted';
        round = welcome.openRound;
      }
      return this._sessionsLost === sessionsLost ? { round } : 'session-lost';
    }
  }

  /** Null when this tab is not going to reconnect on its own. */
  private _nextWelcome(): Promise<{ openRound: TRound | null } | null> {
    const willReconnect = () => ['connecting', 'reconnecting', 'ready'].includes(this._connection.status);
    if (!willReconnect()) return Promise.resolve(null);
    return new Promise((resolve) => {
      const finish = (welcome: { openRound: TRound | null } | null) => {
        stopWelcome();
        stopStatus();
        resolve(welcome);
      };
      const stopWelcome = this._connection.on('welcome', finish);
      const stopStatus = this._connection.on('status', () => { if (!willReconnect()) finish(null); });
    });
  }

  private _resume(openRound: TRound | null): void {
    if (openRound === null) {
      if (this._state === 'connecting') this._setState('idle');
      return;
    }
    this._setState('presenting');
    this.emit('openRound', openRound);
  }

  private async _refreshBalance(): Promise<void> {
    try {
      this._setBalance((await this._connection.request('get_balance', {})).balance);
    } catch {
      // The next welcome brings it.
    }
  }

  private _wait(ms: number): Promise<void> {
    return new Promise((resolve) => this._clock.schedule(ms, resolve));
  }

  private _setBalance(balance: number): void {
    this._balance = balance;
    this.emit('balance', balance);
  }

  private _setState(state: FlowState): void {
    if (this._state === state) return;
    this._state = state;
    this.emit('state', state);
  }
}
