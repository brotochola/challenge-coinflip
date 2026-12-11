import { Vec3 } from 'ogl';
import { createNode } from '../framework/ui/UIElement.ts';
import headsImage from './art/coin-heads-large.webp';
import tailsImage from './art/coin-tails-large.webp';
import { HALF_THICKNESS } from './coinMesh.ts';
import { PITCH_UP } from './coinMotion.ts';
import type { Pose } from './coinMotion.ts';
import type { CoinView, Framing } from './coinView.ts';
import './cssCoin.css';

/** Gold discs stacked between the two faces. From the side, they are the thickness of the coin. */
const EDGE_DISCS = 9;

/**
 * The coin for a device with no WebGL 2: two pictures back to back, turned in 3D by the browser.
 *
 * It makes the same flip, because it gets the same poses. What it does not have is the relief that
 * answers to the light of the stadium. Nobody downloads it unless they need it.
 */
export class CssCoin implements CoinView {
  readonly root = createNode('div', { class: 'coin-view' });
  private readonly _shadow = createNode('div', { class: 'css-coin-shadow' });
  private readonly _coin = createNode('div', { class: 'css-coin' });
  private readonly _pictures: HTMLImageElement[] = [];
  private readonly _pitch = new Vec3();
  private readonly _axis = new Vec3();
  private readonly _onPitch = new Vec3();
  private _radius = 0;
  private _climb = 0;

  constructor() {
    const faces = [this._createFace('heads', headsImage), this._createFace('tails', tailsImage)];
    const discs = Array.from({ length: EDGE_DISCS }, (_, index) => {
      const disc = createNode('div', { class: 'css-coin-disc' });
      disc.style.setProperty('--depth', String((2 * index) / (EDGE_DISCS - 1) - 1));
      return disc;
    });
    this._coin.style.setProperty('--half-thickness', `calc(var(--size) * ${HALF_THICKNESS / 2})`);
    this._coin.append(createNode('div', { class: 'css-coin-rim' }), ...discs, ...faces);
    this.root.append(this._shadow, this._coin);
  }

  async load(): Promise<void> {
    await Promise.all(this._pictures.map((picture) => picture.decode()));
  }

  layout({ radius, distance, climb }: Framing, pitch: Vec3): void {
    this._radius = radius;
    this._climb = climb;
    this._pitch.copy(pitch);
    this.root.style.perspective = `${distance * radius}px`;
  }

  draw({ position, quaternion }: Pose, camera: number): void {
    const up = camera * this._climb;
    // In CSS down is positive, so everything is seen in a mirror: the turn goes the other way around x and z.
    const turn = 2 * Math.acos(Math.max(-1, Math.min(1, quaternion.w)));
    this._coin.style.transform = `${this._at(position, up)} rotate3d(${-quaternion.x}, ${quaternion.y}, ${-quaternion.z}, ${turn}rad)`;

    this._axis.set(0, 0, 1).applyQuaternion(quaternion);
    // The light on the metal moves with the way it looks at the player.
    this._coin.style.setProperty('--shine', String((this._axis.x + this._axis.y) * Math.sign(this._axis.z || 1)));

    const height = this._onPitch.copy(position).sub(this._pitch).dot(PITCH_UP);
    this._onPitch.copy(PITCH_UP).multiply(-height).add(position);
    // The higher the coin, the softer and weaker its shadow. Seen from its edge, the coin leaves only a line.
    const open = Math.max(0.12, Math.abs(this._axis.dot(PITCH_UP)));
    const spread = 1.08 + 0.13 * Math.max(0, height);
    this._shadow.style.transform = `${this._at(this._onPitch, up)} rotateX(70deg) scale(${spread}, ${open * spread})`;
    this._shadow.style.opacity = String(1 / (1 + Math.max(0, height) * 0.45));
  }

  private _createFace(side: string, url: string): HTMLElement {
    const picture = createNode('img');
    picture.src = url;
    picture.alt = '';
    this._pictures.push(picture);
    return createNode('div', { class: `css-coin-face is-${side}` }, [picture, createNode('div', { class: 'css-coin-shine' })]);
  }

  /** A point of the world as the browser wants it, with the camera `up` units above its rest. */
  private _at({ x, y, z }: Vec3, up: number): string {
    return `translate3d(${x * this._radius}px, ${(up - y) * this._radius}px, ${z * this._radius}px)`;
  }
}
