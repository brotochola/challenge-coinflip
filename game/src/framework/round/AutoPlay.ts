import { Emitter } from '../Emitter.ts';

/** What the player chose. `null` is no limit. */
export type AutoSettings = { rounds: number | null; lossLimit: number | null };

/**
 * Why autoplay stopped. `player` pressed Stop, and `told` means something else on the screen already
 * says why, such as an alert: no second message for it.
 */
export type AutoStop = 'finished' | 'player' | 'told' | 'lossLimit' | 'balance' | 'multiplier' | 'connection' | 'hidden';

/** What the next round would be played with. */
export type NextRound = { balance: number; bet: number; multiplier: number };

/**
 * Bets on its own, one round after another, with what the player chose when it started.
 *
 * It only decides whether the next round may go: the rounds themselves are ordinary ones. It stops
 * before anything the player did not agree to when it started: a multiplier they did not see, a bet
 * that could take the loss past their limit, or a bet the balance does not cover.
 */
export class AutoPlay extends Emitter<{ change: void; stop: AutoStop }> {
  private _settings: AutoSettings | null = null;
  private _played = 0;
  private _startBalance = 0;
  private _multiplier = 0;

  get isRunning(): boolean {
    return this._settings !== null;
  }

  /** Rounds started since it began, the one being played included. */
  get played(): number {
    return this._played;
  }

  /** How many rounds it was asked for, or null for no end. */
  get rounds(): number | null {
    return this._settings?.rounds ?? null;
  }

  /** `multiplier` is the one the player sees as they start it: any other one stops it. */
  start(settings: AutoSettings, { balance, multiplier }: { balance: number; multiplier: number }): void {
    this._settings = settings;
    this._played = 0;
    this._startBalance = balance;
    this._multiplier = multiplier;
    this.emit('change', undefined);
  }

  /** Before each round. True if it may go, and then it counts; false if autoplay stopped instead. */
  next({ balance, bet, multiplier }: NextRound): boolean {
    const settings = this._settings;
    if (settings === null) return false;
    const reason: AutoStop | null =
      settings.rounds !== null && this._played >= settings.rounds ? 'finished'
      : multiplier !== this._multiplier ? 'multiplier'
      : bet > balance ? 'balance'
      // Even a loss of the whole bet must stay inside the limit.
      : settings.lossLimit !== null && this._startBalance - balance + bet > settings.lossLimit ? 'lossLimit'
      : null;
    if (reason !== null) {
      this.stop(reason);
      return false;
    }
    this._played += 1;
    this.emit('change', undefined);
    return true;
  }

  stop(reason: AutoStop): void {
    if (this._settings === null) return;
    this._settings = null;
    this.emit('change', undefined);
    this.emit('stop', reason);
  }
}
