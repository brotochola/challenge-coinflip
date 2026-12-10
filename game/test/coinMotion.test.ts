import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landingEasing, planLanding } from '../src/coinflip/coinMotion.ts';

const SPEEDS = [0.3, 1.08, 4];
const DURATIONS = [120, 300, 900];

/** The height of the easing curve, with the control points landingEasing gives it. */
const height = (push: number, time: number) =>
  3 * push * time * (1 - time) ** 2 + 3 * time ** 2 * (1 - time) + time ** 3;

/** Every combination of a thousand angles, both sides, and some speeds and durations. */
function* landings() {
  for (const speed of SPEEDS) {
    for (const duration of DURATIONS) {
      for (const side of ['heads', 'tails'] as const) {
        for (let angle = 0; angle < 1000; angle += 1.0007) {
          yield { angle, side, speed, duration, landing: planLanding(angle, side, speed, duration) };
        }
      }
    }
  }
}

test('lands on the side the server said, from any angle', () => {
  for (const { angle, side, speed, duration, landing } of landings()) {
    assert.equal(landing.to % 360, side === 'heads' ? 0 : 180, `${side} from ${angle} at ${speed} in ${duration}`);
  }
});

test('never turns back, and never turns a whole extra turn', () => {
  for (const { angle, speed, duration, landing } of landings()) {
    const distance = landing.to - angle;
    const braking = (speed * duration) / 2;
    assert.ok(distance >= braking - 1e-9 && distance < braking + 360, `${distance} with ${braking} of braking`);
    let previous = 0;
    for (let time = 0.05; time < 1; time += 0.05) {
      const now = height(landing.push, time);
      assert.ok(now > previous && now <= 1 + 1e-9, `goes back at ${time} with ${landing.push}`);
      previous = now;
    }
  }
});

test('starts landing at the speed it was spinning, and ends stopped', () => {
  const step = 1e-6;
  for (const { angle, speed, duration, landing } of landings()) {
    const distance = landing.to - angle;
    const first = (height(landing.push, step) * distance) / (step * duration);
    assert.ok(Math.abs(first - speed) < speed * 1e-3, `leaves at ${first} instead of ${speed}`);
    const last = ((1 - height(landing.push, 1 - step)) * distance) / (step * duration);
    assert.ok(last < speed * 1e-3, `is still turning at ${last}`);
  }
});

test('writes the curve in the form the browser reads', () => {
  assert.equal(landingEasing({ to: 540, push: 0.5 }), `cubic-bezier(${1 / 3}, 0.5, ${2 / 3}, 1)`);
});
