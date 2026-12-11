import type { Round } from './net/protocol.ts';

/** One flip of the history: the round as the server sent it, and when this phone showed its result. */
export type LoggedRound<TRound extends Round> = { readonly round: TRound; readonly at: number };

/** Where the history is kept: the browser's storage, or a map in the tests. */
export type RoundStorage = Pick<Storage, 'getItem' | 'setItem'>;

type RoundLogOptions<TRound extends Round> = {
  /** One history for each game and player. */
  key: string;
  /** The game's check for its rounds, the same one every message goes through. */
  isRound: (value: unknown) => value is TRound;
  storage?: RoundStorage | null;
};

/** Enough to look back on a visit, and little to store. */
const KEPT = 50;

/**
 * The rounds this phone has shown, newest first, kept between visits only so that the player can look
 * back at them. Nothing reads them to decide anything: the balance and an open round always come from
 * the server. The server has no history to ask for, so this is all a client can have.
 */
export class RoundLog<TRound extends Round> {
  private readonly _key: string;
  private readonly _isRound: (value: unknown) => value is TRound;
  private readonly _storage: RoundStorage | null;
  private _entries: LoggedRound<TRound>[];

  constructor({ key, isRound, storage = browserStorage() }: RoundLogOptions<TRound>) {
    this._key = key;
    this._isRound = isRound;
    this._storage = storage;
    this._entries = this._read();
  }

  get entries(): readonly LoggedRound<TRound>[] {
    return this._entries;
  }

  /** A round whose result the player has just seen. One shown again after a reload counts once. */
  add(round: TRound, at = Date.now()): boolean {
    if (this._entries.some((entry) => entry.round.id === round.id)) return false;
    this._entries = [{ round, at }, ...this._entries].slice(0, KEPT);
    try {
      this._storage?.setItem(this._key, JSON.stringify(this._entries));
    } catch {
      // Full or blocked: the history lasts until the page closes.
    }
    return true;
  }

  private _read(): LoggedRound<TRound>[] {
    try {
      const stored: unknown = JSON.parse(this._storage?.getItem(this._key) ?? '[]');
      if (!Array.isArray(stored)) return [];
      // Anyone can edit the storage: an entry with the wrong shape is dropped, as a message would be.
      return stored.filter((entry: Partial<LoggedRound<TRound>> | null): entry is LoggedRound<TRound> =>
        typeof entry?.at === 'number' && this._isRound(entry.round)).slice(0, KEPT);
    } catch {
      return [];
    }
  }
}

function browserStorage(): RoundStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Some embedded views block storage.
    return null;
  }
}
