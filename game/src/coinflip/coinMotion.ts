import { Quat, Vec3 } from 'ogl';
import type { Side } from './CoinRound.ts';
import { HALF_THICKNESS } from './coinMesh.ts';

/**
 * How the coin moves: where it is and how it is turned at every moment of each movement. Only sums,
 * with no page and no drawing, so the tests can check that it always ends on the right side.
 *
 * One unit is the radius of the coin when it is close to the player. Times are in milliseconds and
 * angles in degrees. The angle of the flip only grows: 0 shows heads, 180 tails, 360 heads again.
 */

export type Pose = { position: Vec3; quaternion: Quat };

/** The places the coin goes through. They follow the layout, so they can change during a flip. */
export type Places = {
  /** In front of the player. */
  hero: Vec3;
  /** Where it spins while there is no result. */
  top: Vec3;
  /** On the pitch. */
  pitch: Vec3;
};

export type Move = {
  duration: number;
  /** Puts the coin where it is at that moment. */
  pose(coin: Pose, time: number): void;
  /** When it hits something, and how hard, from 0 to 1. */
  hits?: { at: number; strength: number }[];
};

const SPIN_SPEED = 1.08; // Three turns per second.
export const RISE_MS = 420;
const FALL_MS = 430;
/** How long each bounce takes and how high it goes. */
const BOUNCES = [{ ms: 300, height: 0.55 }, { ms: 170, height: 0.13 }];
const TURNING_MS = FALL_MS + BOUNCES.reduce((sum, { ms }) => sum + ms, 0);
const WOBBLE_MS = 420;
/** The wobble starts before the last bounce ends, or the two would look like separate things. */
const WOBBLE_EARLY_MS = 110;
const ON_THE_PITCH_MS = 90;
/**
 * How late the camera is. If it moved exactly with the coin, the coin would look still. On the way down
 * it hurries, to be there when the coin hits the pitch.
 */
const CAMERA_LAG_MS = { up: 90, down: 35 };
/** How far down the camera looks for a coin on the pitch, next to how far up it goes. */
export const LOOK_DOWN = 0.25;
/** The axis it flips around is a little tilted, as in a real throw. */
const ROLL = -9;

const FACING: Record<Side, number> = { heads: 0, tails: 180 };

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** How much of the pitch is seen from above. The photo is flatter, but then a coin on it would be a line. */
export const PITCH_TILT = radians(20);
/** Straight up from the pitch. */
export const PITCH_UP = new Vec3(0, Math.cos(PITCH_TILT), Math.sin(PITCH_TILT));
/** From lying on the pitch to facing the player. */
const STAND_UP = 70;

const X = new Vec3(1, 0, 0);
const Y = new Vec3(0, 1, 0);
const Z = new Vec3(0, 0, 1);

const easeOut = (u: number) => 1 - (1 - u) ** 3;
const easeInOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
/** Starts slowly, goes a little past the end and comes back. */
const overshoot = (u: number) => 1 + 2.2 * (u ** 1.5 - 1) ** 3 + 1.2 * (u ** 1.5 - 1) ** 2;

const copyOf = ({ position, quaternion }: Pose): Pose => ({ position: new Vec3().copy(position), quaternion: new Quat().copy(quaternion) });

/** Turns the coin around an axis of the world, on top of the way it is now. */
function turnBy({ quaternion }: Pose, axis: Vec3, degrees: number): void {
  quaternion.multiply(new Quat().fromAxisAngle(axis, radians(degrees)), quaternion);
}

/**
 * How to stop on a side from whatever angle the coin has when the result arrives.
 *
 * The server can answer at any moment, so the coin can be anywhere in its turn. The time is fixed,
 * because a landing that sometimes takes longer feels like a delay. What changes is the distance: at
 * least what the coin covers while it brakes evenly, plus the part of a turn it needs to finish on
 * the right side.
 *
 * Returns the angle for each moment, from 0 to 1. It leaves at the speed the coin already has, and
 * ends stopped, so the eye sees one movement and not two.
 */
export function planLanding(angle: number, target: number, duration: number): (u: number) => number {
  const least = angle + (SPIN_SPEED * duration) / 2;
  const distance = Math.ceil((least - target) / 360) * 360 + target - angle;
  const push = (SPIN_SPEED * duration) / distance;
  return (u) => angle + distance * (push * u * (1 - u) ** 2 + 3 * u ** 2 * (1 - u) + u ** 3);
}

/** How far the centre of the coin is from the pitch when it touches it, for the way it is turned. */
export function touchingHeight(quaternion: Quat): number {
  const flat = Math.min(1, Math.abs(new Vec3().copy(Z).applyQuaternion(quaternion).dot(PITCH_UP)));
  return Math.sqrt(1 - flat ** 2) + HALF_THICKNESS * flat;
}

/** The angle of the flip after spinning for some time. */
export const spunAngle = (side: Side, time: number): number => FACING[side] + time * SPIN_SPEED;

/** Up, and then spinning for as long as it takes. `side` is the one it was showing. */
export function rise(coin: Pose, side: Side, places: Places): Move {
  const from = copyOf(coin);
  return {
    duration: Infinity,
    pose(coin, time) {
      const up = Math.min(1, time / RISE_MS);
      coin.position.copy(from.position).lerp(places.top, easeOut(up));
      if (up === 1) coin.position.y += Math.sin((time - RISE_MS) / 260) * 0.09;
      coin.quaternion.fromAxisAngle(X, radians(spunAngle(side, time)));
      turnBy(coin, Z, ROLL * easeOut(up));
      // At rest it was swaying, so it starts from that pose.
      if (time < 120) coin.quaternion.slerp(from.quaternion, 1 - time / 120);
    },
  };
}

/**
 * Down to the pitch, two bounces and a wobble. It ends lying with `side` up.
 *
 * @param angle the angle of the flip when it starts to fall
 * @param yaw how much it is turned when it stops, so that no two falls look the same
 */
export function fall(coin: Pose, angle: number, side: Side, yaw: number, places: Places): Move {
  const { position: from } = copyOf(coin);
  const angleAt = planLanding(angle, FACING[side] - STAND_UP, TURNING_MS);
  return {
    duration: TURNING_MS + WOBBLE_MS + ON_THE_PITCH_MS,
    hits: [{ at: FALL_MS, strength: 1 }, { at: FALL_MS + BOUNCES[0]!.ms, strength: 0.5 }, { at: TURNING_MS, strength: 0.25 }],
    pose(coin, time) {
      const turned = Math.min(1, time / TURNING_MS);
      const fallen = Math.min(1, time / FALL_MS);
      coin.quaternion.fromAxisAngle(X, radians(angleAt(turned)));
      turnBy(coin, Z, ROLL * (1 - fallen));
      turnBy(coin, PITCH_UP, yaw * turned);

      const wobble = (time - TURNING_MS + WOBBLE_EARLY_MS) / (WOBBLE_MS + WOBBLE_EARLY_MS);
      if (wobble > 0 && wobble < 1) {
        // It leans less and less, and the side it leans to goes around faster and faster.
        const lean = 13 * (1 - wobble) ** 1.6 * Math.min(1, wobble * 5);
        const around = 5 * wobble + 9 * wobble ** 2;
        turnBy(coin, new Vec3(Math.cos(around), 0, Math.sin(around)).applyQuaternion(new Quat().fromAxisAngle(X, PITCH_TILT)), lean);
      }

      const aside = new Vec3().copy(from).sub(places.pitch);
      const drop = aside.dot(PITCH_UP);
      aside.sub(new Vec3().copy(PITCH_UP).multiply(drop));
      let height = Math.max(touchingHeight(coin.quaternion), drop * (1 - fallen ** 2));
      let since = time - FALL_MS;
      for (const bounce of BOUNCES) {
        if (since > 0 && since < bounce.ms) height += (bounce.height * 4 * since * (bounce.ms - since)) / bounce.ms ** 2;
        since -= bounce.ms;
      }
      coin.position.copy(PITCH_UP).multiply(height).add(places.pitch).add(aside.multiply(1 - fallen));
    },
  };
}

/** From wherever it is to the player, to show that side. */
export function lift(coin: Pose, side: Side, places: Places, duration: number): Move {
  const from = copyOf(coin);
  const facing = new Quat().fromAxisAngle(X, radians(FACING[side]));
  return {
    duration,
    pose(coin, time) {
      coin.position.copy(from.position).lerp(places.hero, overshoot(time / duration));
      coin.quaternion.copy(from.quaternion).slerp(facing, easeInOut(time / duration));
    },
  };
}

/** Straight from the air to the player, for those in a hurry. The pitch is skipped, the result is not. */
export function catchInTheAir(coin: Pose, angle: number, side: Side, places: Places, duration: number): Move {
  const { position: from } = copyOf(coin);
  const angleAt = planLanding(angle, FACING[side], duration);
  return {
    duration,
    // In the hand of the player, a bit before it stops.
    hits: [{ at: duration * 0.8, strength: 0.5 }],
    pose(coin, time) {
      const u = time / duration;
      coin.position.copy(from).lerp(places.hero, easeInOut(u));
      coin.quaternion.fromAxisAngle(X, radians(angleAt(u)));
      turnBy(coin, Z, ROLL * (1 - u));
    },
  };
}

/**
 * How far up the camera is, `elapsed` milliseconds later: 0 is in front of the player, 1 is level with
 * the coin at the top, and it goes a bit under 0 for a coin on the pitch. It goes after the coin, always
 * a bit late.
 */
export function follow(camera: number, { position }: Pose, { hero, top, pitch }: Places, elapsed: number): number {
  const height = position.y - hero.y;
  const coin = height > 0 ? height / (top.y - hero.y) : -LOOK_DOWN * Math.min(1, height / (pitch.y - hero.y));
  const next = coin + (camera - coin) * Math.exp(-elapsed / CAMERA_LAG_MS[coin > camera ? 'up' : 'down']);
  return Math.abs(next - coin) < 0.0005 ? coin : next;
}

/** In front of the player, still but alive: it sways a little, and the lights run over the metal. */
export function sway(side: Side, places: Places): Move {
  return {
    duration: Infinity,
    pose(coin, time) {
      const seconds = time / 1000;
      const swing = Math.min(1, seconds / 1.2);
      coin.position.copy(places.hero);
      coin.quaternion.fromAxisAngle(X, radians(FACING[side]));
      turnBy(coin, Y, 17 * Math.sin(seconds * 1.15) * swing);
      turnBy(coin, X, 7 * Math.sin(seconds * 0.8) * swing);
    },
  };
}
