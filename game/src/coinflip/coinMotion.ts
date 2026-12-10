import type { Side } from './CoinRound.ts';

/**
 * The sums behind the coin's movement. Angles are in degrees and only ever grow: 0 shows heads, 180
 * shows tails, 360 shows heads again.
 */

const FULL_TURN = 360;
const FACE_ANGLE: Record<Side, number> = { heads: 0, tails: 180 };

export type Landing = {
  /** The angle to stop at. It always shows the side asked for. */
  to: number;
  /** The height of the first control point of the easing curve. See `landingEasing`. */
  push: number;
};

/**
 * How to stop on a side from whatever angle the coin has when the result arrives.
 *
 * The server can answer at any moment, so the coin can be anywhere in its turn. The time to land is
 * fixed, because a landing that sometimes takes longer feels like a delay. What changes is the
 * distance: at least what the coin covers while it brakes evenly, plus the part of a turn it needs
 * to finish on the right side.
 *
 * @param speed in degrees per millisecond
 * @param duration in milliseconds
 */
export function planLanding(angle: number, side: Side, speed: number, duration: number): Landing {
  const least = angle + (speed * duration) / 2;
  const to = Math.ceil((least - FACE_ANGLE[side]) / FULL_TURN) * FULL_TURN + FACE_ANGLE[side];
  // The curve leaves at three times its first control point, and it has to leave at the coin's speed.
  return { to, push: (speed * duration) / (3 * (to - angle)) };
}

/**
 * Starts at the speed the coin already has and ends at zero, so the eye sees one movement and not
 * two. With the control points at one and two thirds, time runs evenly along the curve and only the
 * heights matter.
 */
export const landingEasing = ({ push }: Landing): string => `cubic-bezier(${1 / 3}, ${push}, ${2 / 3}, 1)`;
