import { randomId } from '../randomId.ts';

/**
 * What the client remembers between visits: who the player is and which session to resume.
 *
 * Deliberately nothing else. Balances, quotes and open rounds are never stored, because anyone can
 * edit the browser's storage: after a reload they come from the server again. The history keeps the
 * rounds already seen apart, in RoundLog, only to show them.
 */
export interface SessionStore {
  readonly userId: string;
  sessionId: string | null;
}

export class BrowserSessionStore implements SessionStore {
  readonly userId: string;
  private readonly _sessionKey: string;
  /** Used when the browser blocks storage, as some embedded views do. The game still works, without resuming after a reload. */
  private readonly _fallback = new Map<string, string>();

  constructor(gameId: string, userId: string | null = null) {
    this.userId = userId ?? this._read('userId') ?? `guest-${randomId()}`;
    if (userId === null) this._write('userId', this.userId);
    this._sessionKey = `session:${gameId}:${this.userId}`;
  }

  get sessionId(): string | null {
    return this._read(this._sessionKey);
  }

  set sessionId(value: string | null) {
    this._write(this._sessionKey, value);
  }

  private _read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return this._fallback.get(key) ?? null;
    }
  }

  private _write(key: string, value: string | null): void {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      if (value === null) this._fallback.delete(key);
      else this._fallback.set(key, value);
    }
  }
}
