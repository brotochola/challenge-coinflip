import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoundLog } from '../src/framework/RoundLog.ts';
import type { RoundStorage } from '../src/framework/RoundLog.ts';
import { isCoinRound } from '../src/coinflip/CoinRound.ts';
import type { CoinRound } from '../src/coinflip/CoinRound.ts';

const round = (id: string, payout = 0): CoinRound => ({ id, bet: 10, pick: 'heads', result: payout > 0 ? 'heads' : 'tails', multiplier: 1.95, payout, state: 'acked' });

/** The browser's storage, as a map. */
function memoryStorage(): RoundStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
}

const open = (storage: RoundStorage | null, key = 'history:coinflip:ana') => new RoundLog({ key, isRound: isCoinRound, storage });
const ids = (log: RoundLog<CoinRound>) => log.entries.map((entry) => entry.round.id);

test('the newest round comes first, and one shown again after a reload counts once', () => {
  const log = open(memoryStorage());
  assert.equal(log.add(round('r1'), 1), true);
  assert.equal(log.add(round('r2', 19.5), 2), true);
  assert.equal(log.add(round('r1'), 3), false);
  assert.deepEqual(ids(log), ['r2', 'r1']);
  assert.deepEqual(log.entries[0], { round: round('r2', 19.5), at: 2 });
});

test('it is still there after a reload, and each player has their own', () => {
  const storage = memoryStorage();
  open(storage).add(round('r1'));
  assert.deepEqual(ids(open(storage)), ['r1']);
  assert.deepEqual(ids(open(storage, 'history:coinflip:bea')), []);
});

test('it keeps the last 50', () => {
  const log = open(memoryStorage());
  for (let index = 1; index <= 60; index += 1) log.add(round(`r${index}`));
  assert.equal(log.entries.length, 50);
  assert.equal(log.entries[0]!.round.id, 'r60');
  assert.equal(log.entries.at(-1)!.round.id, 'r11');
});

test('an edited storage loses only what has the wrong shape', () => {
  const storage = memoryStorage();
  const kept = { round: round('r1'), at: 1 };
  storage.map.set('history:coinflip:ana', JSON.stringify([
    kept,
    { round: { ...round('r2'), result: 'edge' }, at: 2 },
    { round: { ...round('r3'), payout: '1000000' }, at: 3 },
    { round: round('r4') },
    null,
    'r5',
  ]));
  assert.deepEqual(open(storage).entries, [kept]);
  storage.map.set('history:coinflip:ana', '{not json');
  assert.deepEqual(open(storage).entries, []);
  storage.map.set('history:coinflip:ana', '{"round":{}}');
  assert.deepEqual(open(storage).entries, []);
});

test('without storage it lasts until the page closes', () => {
  const blocked: RoundStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  };
  for (const storage of [null, blocked]) {
    const log = open(storage);
    log.add(round('r1'));
    assert.deepEqual(ids(log), ['r1']);
  }
});
