/**
 * The messages of the game server, and the check every incoming one goes through.
 *
 * Only what is the same for every game lives here. A game adds its own fields to Round (the coin
 * adds `pick` and `result`) and provides the guard that checks them.
 */

export interface Round {
  readonly id: string;
  readonly bet: number;
  /** The multiplier the server applied. It can differ from the one it quoted. */
  readonly multiplier: number;
  /** Zero on a loss. */
  readonly payout: number;
  readonly state: 'open' | 'acked';
}

/** INSUFFICIENT_BALANCE is not in the brief, but the server sends it. */
export type ErrorCode = 'INVALID_BET' | 'QUOTE_EXPIRED' | 'ROUND_OPEN' | 'INSUFFICIENT_BALANCE' | 'INTERNAL';

export type Quote = { quoteId: string; bet: number; multiplier: number; expiresAt: string };

/** `resumed` is not in the brief either, so it may be missing. */
export type Welcome<TRound> = { sessionId: string; balance: number; openRound: TRound | null; resumed?: boolean };

/** What each request sends. Anything the game adds to a bet travels in place_round. */
export type Requests = {
  hello: { clientVersion: string };
  ping: Record<string, never>;
  get_balance: Record<string, never>;
  get_open_round: Record<string, never>;
  get_quote: { bet: number };
  place_round: { bet: number; quoteId: string } & Record<string, unknown>;
  ack_round: { roundId: string };
};

/** What the server answers to each request, when it is not an error. */
export type Replies<TRound> = {
  hello: Welcome<TRound>;
  ping: Record<string, never>;
  get_balance: { balance: number };
  get_open_round: { round: TRound | null };
  get_quote: Quote;
  place_round: { round: TRound };
  ack_round: { roundId: string; balance: number };
};

export type RequestType = keyof Requests;

export const REPLY_TYPE: { readonly [K in RequestType]: string } = {
  hello: 'welcome',
  ping: 'pong',
  get_balance: 'balance',
  get_open_round: 'open_round',
  get_quote: 'quote',
  place_round: 'round',
  ack_round: 'acked',
};

/** Messages the server sends on its own. */
export type Push =
  | { type: 'balance_changed'; balance: number }
  | { type: 'quote_changed'; quoteId: string; bet: number; multiplier: number }
  | { type: 'session_replaced' };

export type Incoming =
  | { kind: 'reply'; reqId: string; type: string; body: unknown }
  | { kind: 'error'; reqId: string; code: ErrorCode; message: string }
  | { kind: 'push'; push: Push };

export type RoundGuard<TRound extends Round> = (value: unknown) => value is TRound;

type Fields = Record<string, unknown>;

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Checks the fields every game shares. A game's own guard starts by calling this one. */
export function isRound(value: unknown): value is Round {
  return isFields(value)
    && isText(value['id'])
    && isAmount(value['bet'])
    && isAmount(value['multiplier'])
    && isAmount(value['payout'])
    && (value['state'] === 'open' || value['state'] === 'acked');
}

/**
 * Reads one message. Returns null when it is not a message we know, or when a field is missing or
 * has the wrong type: a message we cannot trust is treated as one that never arrived, and the usual
 * recovery for a lost reply takes over. Nothing unchecked goes past this function.
 */
export function decodeMessage<TRound extends Round>(text: string, isGameRound: RoundGuard<TRound>): Incoming | null {
  let fields: unknown;
  try {
    fields = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isFields(fields) || !isText(fields['type'])) return null;

  const push = decodePush(fields);
  if (push !== null) return { kind: 'push', push };

  const { reqId, type, ...body } = fields;
  if (!isText(reqId)) return null;
  if (type === 'error') {
    return { kind: 'error', reqId, code: body['code'] as ErrorCode, message: String(body['message']) };
  }
  return isReply(type as string, body, isGameRound) ? { kind: 'reply', reqId, type: type as string, body } : null;
}

function decodePush(fields: Fields): Push | null {
  const { type, balance, quoteId, bet, multiplier } = fields;
  if (type === 'session_replaced') return { type };
  if (type === 'balance_changed' && isAmount(balance)) return { type, balance };
  if (type === 'quote_changed' && isText(quoteId) && isAmount(bet) && isAmount(multiplier)) {
    return { type, quoteId, bet, multiplier };
  }
  return null;
}

function isReply(type: string, body: Fields, isGameRound: RoundGuard<Round>): boolean {
  switch (type) {
    case 'welcome':
      return isText(body['sessionId']) && isAmount(body['balance'])
        && (body['openRound'] === null || isGameRound(body['openRound']));
    case 'balance':
      return isAmount(body['balance']);
    case 'quote':
      return isText(body['quoteId']) && isAmount(body['bet']) && isAmount(body['multiplier']) && isText(body['expiresAt']);
    case 'open_round':
      return body['round'] === null || isGameRound(body['round']);
    case 'round':
      return isGameRound(body['round']);
    case 'acked':
      return isText(body['roundId']) && isAmount(body['balance']);
    case 'pong':
      return true;
    default:
      return false;
  }
}
