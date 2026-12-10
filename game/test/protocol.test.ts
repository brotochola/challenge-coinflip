import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeMessage } from '../src/framework/net/protocol.ts';
import { isCoinRound } from '../src/coinflip/CoinRound.ts';

const round = { id: 'r1', bet: 10, pick: 'heads', result: 'tails', multiplier: 1.95, payout: 0, state: 'open' };
const decode = (message: unknown) => decodeMessage(JSON.stringify(message), isCoinRound);

test('reads a reply, an error and a push', () => {
  assert.deepEqual(decode({ reqId: 'a', type: 'round', round }), { kind: 'reply', reqId: 'a', type: 'round', body: { round } });
  assert.deepEqual(decode({ reqId: 'a', type: 'error', code: 'INTERNAL', message: 'x' }), { kind: 'error', reqId: 'a', code: 'INTERNAL', message: 'x' });
  assert.deepEqual(decode({ type: 'balance_changed', balance: 990 }), { kind: 'push', push: { type: 'balance_changed', balance: 990 } });
});

test('a message that cannot be trusted counts as one that never arrived', () => {
  const broken: [string, unknown][] = [
    ['a side that does not exist', { reqId: 'a', type: 'round', round: { ...round, result: 'edge' } }],
    ['no result', { reqId: 'a', type: 'round', round: { ...round, result: undefined } }],
    ['payout as text', { reqId: 'a', type: 'round', round: { ...round, payout: '19.5' } }],
    ['a negative balance', { reqId: 'a', type: 'balance', balance: -1 }],
    ['a quote without multiplier', { reqId: 'a', type: 'quote', quoteId: 'q', bet: 10, expiresAt: 'x' }],
    ['a broken round in welcome', { reqId: 'a', type: 'welcome', sessionId: 's', balance: 1, openRound: {} }],
    ['an unknown type', { reqId: 'a', type: 'jackpot' }],
    ['a reply without reqId', { type: 'balance', balance: 1 }],
    ['a list', []],
  ];
  for (const [name, message] of broken) assert.equal(decode(message), null, name);
  assert.equal(decodeMessage('{not json', isCoinRound), null);
});
