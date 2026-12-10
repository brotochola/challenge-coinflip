import { Container, Sprite } from 'pixi.js';
import type { Texture } from 'pixi.js';
import type { Side } from './CoinRound.ts';

const HALF_TURN = Math.PI;
const SPIN_SPEED = 0.019; // Radians per millisecond: three turns per second.
const LANDING_MS = 900;
const CANCEL_MS = 500;

/** The coin. Its angle is all there is to it: 0 shows heads, half a turn shows tails. */
export class Coin extends Container {
  private readonly _faces: Record<Side, Sprite>;
  private _angle = 0;
  private _restAngle = 0;
  private _spinning = false;
  private _cancelling: { elapsed: number; done: () => void } | null = null;
  private _landing: { from: number; to: number; elapsed: number; done: () => void } | null = null;

  constructor(textures: Record<Side, Texture>) {
    super();
    this._faces = { heads: new Sprite(textures.heads), tails: new Sprite(textures.tails) };
    for (const face of Object.values(this._faces)) {
      face.anchor.set(0.5);
      this.addChild(face);
    }
    this._render();
  }

  /** Spins until it is told where to land. */
  spin(): void {
    this._restAngle = this._angle;
    this._spinning = true;
  }

  /** Slows down from the angle it has now, whatever it is, and stops on that side. */
  landOn(side: Side): Promise<void> {
    const offset = side === 'heads' ? 0 : HALF_TURN;
    // Enough turns that slowing down looks natural, ending exactly on the side.
    const least = this._angle + (SPIN_SPEED * LANDING_MS) / 2;
    const to = Math.ceil((least - offset) / (2 * HALF_TURN)) * 2 * HALF_TURN + offset;
    this._spinning = false;
    return new Promise((done) => { this._landing = { from: this._angle, to, elapsed: 0, done }; });
  }

  /**
   * There is no result. The coin fades out in the air and comes back as it was before the flip,
   * because coming down on a side would look like one.
   */
  cancelSpin(): Promise<void> {
    return new Promise((done) => { this._cancelling = { elapsed: 0, done }; });
  }

  update(elapsedMs: number): void {
    if (this._spinning) this._angle += SPIN_SPEED * elapsedMs;
    if (this._landing !== null) {
      const landing = this._landing;
      landing.elapsed = Math.min(landing.elapsed + elapsedMs, LANDING_MS);
      const left = 1 - landing.elapsed / LANDING_MS;
      this._angle = landing.from + (landing.to - landing.from) * (1 - left * left);
      if (landing.elapsed === LANDING_MS) {
        this._landing = null;
        landing.done();
      }
    }
    if (this._cancelling !== null) {
      const cancelling = this._cancelling;
      cancelling.elapsed = Math.min(cancelling.elapsed + elapsedMs, CANCEL_MS);
      const progress = cancelling.elapsed / CANCEL_MS;
      this.alpha = Math.abs(1 - 2 * progress);
      if (progress >= 0.5 && this._spinning) {
        this._spinning = false;
        this._angle = this._restAngle;
      }
      if (progress === 1) {
        this._cancelling = null;
        cancelling.done();
      }
    }
    this._render();
  }

  private _render(): void {
    // Seen from the front, a turning disc is an ellipse as tall as the cosine of its angle.
    const height = Math.cos(this._angle);
    this._faces.heads.visible = height >= 0;
    this._faces.tails.visible = height < 0;
    this._faces.heads.scale.y = this._faces.tails.scale.y = Math.abs(height);
  }
}
