import { isRound } from '../framework/net/protocol.ts';
import type { Round } from '../framework/net/protocol.ts';

export type Side = 'heads' | 'tails';

/** A round of this game: the player's pick and the side the server decided. */
export interface CoinRound extends Round {
  readonly pick: Side;
  readonly result: Side;
}

const isSide = (value: unknown): value is Side => value === 'heads' || value === 'tails';

export function isCoinRound(value: unknown): value is CoinRound {
  if (!isRound(value)) return false;
  const { pick, result } = value as Partial<CoinRound>;
  return isSide(pick) && isSide(result);
}
