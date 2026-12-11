import type { Vec3 } from 'ogl';
import type { Places, Pose } from './coinMotion.ts';

/**
 * What is between the movement of the coin and the drawing of it. There are two ways to draw it, with
 * WebGL (coinScene.ts) and with CSS (CssCoin.ts), and the same flip has to look the same in both.
 *
 * One unit is the radius of the coin when it is close to the player.
 */
export type CoinView = {
  readonly root: HTMLElement;
  /** Fails if a picture does not arrive. */
  load(): Promise<void>;
  layout(framing: Framing, pitch: Vec3): void;
  /** `camera` is how far up it is, from 0 to 1, and a bit under 0 when it looks down. */
  draw(pose: Pose, camera: number): void;
};

/** What the camera sees. */
export type Framing = {
  /** The size of the view and of the coin, in CSS pixels. */
  width: number;
  height: number;
  radius: number;
  /** From the camera to the coin in front of the player, in units. */
  distance: number;
  /** How far up the camera goes after the coin, in units. */
  climb: number;
};

type Area = { x: number; y: number; width: number; height: number };

/** From the top of the view to the bottom, in degrees. */
export const FIELD_OF_VIEW = 28;

/** How big the coin looks in each place, next to its size in front of the player. */
const TOP_SCALE = 0.8;
const PITCH_SCALE = 0.72;

/**
 * Works out the places of the flip for a layout: the coin in the middle of `stage` with that `radius`,
 * and the pitch `landing` pixels down. When the camera is at the top with the coin, the pitch has gone
 * `climb` down. Everything in CSS pixels, relative to the view.
 */
export function frame(places: Places, { width, height }: Area, stage: Area, radius: number, landing: number, climb: number): Framing {
  const distance = height / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360) / radius;
  const centerX = stage.x + stage.width / 2;
  /** The point that is seen at that height of the view when the coin looks `scale` times its size. */
  const at = (y: number, scale: number): [number, number, number] =>
    [(centerX - width / 2) / radius / scale, (height / 2 - y) / radius / scale, distance * (1 - 1 / scale)];
  places.hero.set(...at(stage.y + stage.height / 2, 1));
  places.top.set(...at(stage.y + stage.height * 0.3, TOP_SCALE));
  places.pitch.set(...at(landing, PITCH_SCALE));
  const units = climb / radius / PITCH_SCALE;
  places.top.y += units;
  return { width, height, radius, distance, climb: units };
}
