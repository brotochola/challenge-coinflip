import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quat, Vec3 } from 'ogl';
import { catchInTheAir, fall, follow, lift, LOOK_DOWN, planLanding, PITCH_UP, rise, spunAngle, touchingHeight } from '../src/coinflip/coinMotion.ts';
import type { Move, Places, Pose } from '../src/coinflip/coinMotion.ts';
import type { Side } from '../src/coinflip/CoinRound.ts';
import { HALF_THICKNESS } from '../src/coinflip/coinMesh.ts';

const SIDES: Side[] = ['heads', 'tails'];
const FRAME_MS = 1000 / 60;
const places: Places = { hero: new Vec3(0, 0.4, 0), top: new Vec3(0, 2, -4), pitch: new Vec3(0, -2.4, -6) };

const pose = (): Pose => ({ position: new Vec3().copy(places.hero), quaternion: new Quat() });

/** The way a side of the coin is looking. */
const looking = ({ quaternion }: Pose, side: Side) => new Vec3(0, 0, side === 'heads' ? 1 : -1).applyQuaternion(quaternion);

/** Plays a movement frame by frame, and calls `check` after each one. */
function play(move: Move, coin: Pose, check: () => void = () => {}): void {
  for (let time = 0; time < move.duration; time += FRAME_MS) {
    move.pose(coin, time);
    check();
  }
  move.pose(coin, move.duration);
  check();
}

/** Every side to start from, every side to end on, and a thousand moments for the answer to arrive. */
function* flips() {
  for (const before of SIDES) {
    for (const side of SIDES) {
      for (let moment = 0; moment < 1000; moment += 1) {
        const flown = 200 + moment * 3.77;
        const coin = pose();
        rise(coin, before, places).pose(coin, flown);
        yield { side, coin, angle: spunAngle(before, flown), yaw: (moment % 70) - 35, name: `${before} to ${side} after ${flown} ms` };
      }
    }
  }
}

test('falls with the side the server said looking up', () => {
  for (const { side, coin, angle, yaw, name } of flips()) {
    const move = fall(coin, angle, side, yaw, places);
    move.pose(coin, move.duration);
    assert.ok(looking(coin, side).dot(PITCH_UP) > 0.9999, name);
  }
});

test('shows the player that side, upright, whether it fell on the pitch or not', () => {
  for (const { side, coin, angle, yaw, name } of flips()) {
    const caught = { position: new Vec3().copy(coin.position), quaternion: new Quat().copy(coin.quaternion) };
    const quick = catchInTheAir(caught, angle, side, places, 380);
    quick.pose(caught, quick.duration);
    const down = fall(coin, angle, side, yaw, places);
    down.pose(coin, down.duration);
    const up = lift(coin, side, places, 620);
    up.pose(coin, up.duration);
    for (const shown of [coin, caught]) {
      assert.ok(looking(shown, side).z > 0.9999, name);
      assert.ok(shown.position.distance(places.hero) < 1e-6, name);
      // Tails is printed upside down on the back, so it is upright after half a turn.
      const top = new Vec3(0, side === 'heads' ? 1 : -1, 0).applyQuaternion(shown.quaternion);
      assert.ok(top.y > 0.9999, `${name} is upside down`);
    }
  }
});

test('shows that side even if the player gets in a hurry halfway down', () => {
  for (const { side, coin, angle, yaw, name } of flips()) {
    const down = fall(coin, angle, side, yaw, places);
    down.pose(coin, (down.duration * (Math.abs(yaw) + 1)) / 37);
    const up = lift(coin, side, places, 240);
    up.pose(coin, up.duration);
    assert.ok(looking(coin, side).z > 0.9999, name);
  }
});

test('never goes through the pitch', () => {
  let flip = 0;
  for (const { side, coin, angle, yaw, name } of flips()) {
    if (flip++ % 20 !== 0) continue;
    play(fall(coin, angle, side, yaw, places), coin, () => {
      const height = new Vec3().copy(coin.position).sub(places.pitch).dot(PITCH_UP);
      assert.ok(height >= touchingHeight(coin.quaternion) - 1e-6, name);
    });
    const resting = new Vec3().copy(coin.position).sub(places.pitch).dot(PITCH_UP);
    assert.ok(Math.abs(resting - HALF_THICKNESS) < 1e-4, `${name} ends at ${resting}`);
  }
});

test('never jumps: the coin moves a little in every frame', () => {
  let flip = 0;
  for (const { side, coin, angle, yaw, name } of flips()) {
    if (flip++ % 20 !== 0) continue;
    const last = { position: new Vec3().copy(coin.position), quaternion: new Quat().copy(coin.quaternion) };
    const check = () => {
      const moved = last.position.distance(coin.position);
      const turned = (2 * Math.acos(Math.min(1, Math.abs(last.quaternion.dot(coin.quaternion)))) * 180) / Math.PI;
      assert.ok(moved < 0.6 && turned < 32, `${name}: ${moved.toFixed(2)} and ${turned.toFixed(0)} degrees in a frame`);
      last.position.copy(coin.position);
      last.quaternion.copy(coin.quaternion);
    };
    play(fall(coin, angle, side, yaw, places), coin, check);
    const up = lift(coin, side, places, 620);
    up.pose(coin, FRAME_MS);
    assert.ok(last.position.distance(coin.position) < 0.15, `${name}: it jumps off the pitch`);
    play(up, coin, check);
  }
});

test('starts to land at the speed it was spinning, ends stopped, and never turns back', () => {
  for (const duration of [380, 900]) {
    for (let angle = 0; angle < 720; angle += 1.3) {
      for (const target of [0, 180, 110, -70]) {
        const at = planLanding(angle, target, duration);
        assert.ok(Math.abs(((((at(1) - target) % 360) + 540) % 360) - 180) < 1e-6);
        assert.ok(Math.abs((at(1e-6) - at(0)) / (duration * 1e-6) - 1.08) < 0.01);
        assert.ok((at(1) - at(1 - 1e-6)) / (duration * 1e-6) < 0.01);
        for (let u = 0.05; u <= 1; u += 0.05) assert.ok(at(u) > at(u - 0.05));
      }
    }
  }
});

test('the camera gets to the coin at the top, never passes it, and takes the same at any frame rate', () => {
  for (const frame of [1000 / 120, FRAME_MS, 1000 / 24]) {
    const coin = pose();
    const up = rise(coin, 'heads', places);
    let camera = 0;
    for (let time = frame; time <= 1000; time += frame) {
      up.pose(coin, time);
      const before = camera;
      camera = follow(camera, coin, places, frame);
      if (time <= 420) assert.ok(camera >= before && camera <= 1, `${camera} after ${time} ms`);
    }
    // Up there the coin bobs a little, and the camera with it.
    assert.ok(Math.abs(camera - 1) < 0.06, `it ends at ${camera}`);
    for (let time = 0; time < 1000; time += frame) camera = follow(camera, pose(), places, frame);
    assert.equal(camera, 0);
    const down = fall(coin, 0, 'heads', 0, places);
    down.pose(coin, down.duration);
    for (let time = 0; time < 1000; time += frame) camera = follow(camera, coin, places, frame);
    assert.ok(Math.abs(camera + LOOK_DOWN) < 0.02, `on the pitch it ends at ${camera}`);
  }
});
