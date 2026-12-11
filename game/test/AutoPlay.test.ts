import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoPlay } from '../src/framework/round/AutoPlay.ts';
import type { AutoStop } from '../src/framework/round/AutoPlay.ts';

function started(rounds: number | null, lossLimit: number | null, balance = 100, multiplier = 1.95) {
  const auto = new AutoPlay();
  const stops: AutoStop[] = [];
  auto.on('stop', (reason) => stops.push(reason));
  auto.start({ rounds, lossLimit }, { balance, multiplier });
  return { auto, stops };
}

test('autoplay plays the rounds it was asked for, and then says it finished', () => {
  const { auto, stops } = started(3, null);
  const round = { balance: 100, bet: 10, multiplier: 1.95 };
  assert.deepEqual([auto.next(round), auto.next(round), auto.next(round)], [true, true, true]);
  assert.equal(auto.played, 3);
  assert.equal(auto.next(round), false);
  assert.equal(auto.isRunning, false);
  assert.deepEqual(stops, ['finished']);
});

test('autoplay without an end goes on until something stops it', () => {
  const { auto } = started(null, null);
  for (let round = 0; round < 500; round += 1) assert.equal(auto.next({ balance: 100, bet: 10, multiplier: 1.95 }), true);
  assert.equal(auto.isRunning, true);
});

test('autoplay stops before a bet that could take the loss past the limit', () => {
  const { auto, stops } = started(null, 30, 100);
  // Lost 20 so far: losing this bet of 10 too makes 30, which is the limit and still allowed.
  assert.equal(auto.next({ balance: 80, bet: 10, multiplier: 1.95 }), true);
  // Lost 30: one more bet could make it 40.
  assert.equal(auto.next({ balance: 70, bet: 10, multiplier: 1.95 }), false);
  assert.deepEqual(stops, ['lossLimit']);
});

test('the loss limit counts from the balance at the start, so wins give room back', () => {
  const { auto } = started(null, 30, 100);
  // Down 20: this bet could make it 30, the limit. Then a win brings the room back, and a loss is 20.50 down.
  for (const balance of [80, 99.5, 89.5]) assert.equal(auto.next({ balance, bet: 10, multiplier: 1.95 }), true);
});

test('autoplay stops when the balance does not cover the bet', () => {
  const { auto, stops } = started(null, null, 100);
  assert.equal(auto.next({ balance: 5, bet: 10, multiplier: 1.95 }), false);
  assert.deepEqual(stops, ['balance']);
});

test('autoplay stops at a multiplier the player did not see when they started it', () => {
  const { auto, stops } = started(null, null, 100, 1.95);
  assert.equal(auto.next({ balance: 100, bet: 10, multiplier: 1.9 }), false);
  assert.deepEqual(stops, ['multiplier']);
});

test('a stop is said once, and after it no round goes', () => {
  const { auto, stops } = started(10, null);
  auto.stop('player');
  auto.stop('hidden');
  assert.equal(auto.next({ balance: 100, bet: 10, multiplier: 1.95 }), false);
  assert.deepEqual(stops, ['player']);
});
