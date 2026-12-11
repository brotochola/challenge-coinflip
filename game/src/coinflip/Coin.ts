import { Quat, Vec3 } from 'ogl';
import { isCalm } from '../framework/calm.ts';
import { createNode, UIElement } from '../framework/ui/UIElement.ts';
import type { Side } from './CoinRound.ts';
import { drawRays } from './coinRays.ts';
import { CoinScene } from './coinScene.ts';
import { frame } from './coinView.ts';
import type { CoinView } from './coinView.ts';
import { catchInTheAir, fall, follow, lift, rise, RISE_MS, spunAngle, sway } from './coinMotion.ts';
import type { Move, Places, Pose } from './coinMotion.ts';

/** With a fast answer the coin would come down as soon as it got there, and nobody would hold their breath. */
const SHORTEST_FLIGHT_MS = { normal: RISE_MS + 300, fast: 200 };
const LIFT_MS = { normal: 620, fast: 240 };
const CATCH_MS = 380;
/** How far the camera goes, in heights of the screen. Enough to leave the stadium behind. */
const CLIMB = 0.32;
/** Where the middle of the centre circle is, in heights of the screen from the top. */
const CENTER_CIRCLE = 0.72;
const FADE_MS = 220;
/** As long as the message that comes with it. Light that never stops only uses up the battery. */
const WIN_LIGHT_MS = 4_000;

type CoinEvents = {
  /** It hit the pitch or the player's hand, this hard, from 0 to 1. */
  hit: number;
  /** The camera went after it. Everything behind the coin has to be this many pixels lower, or higher if negative. */
  camera: number;
};

/**
 * The coin. It spins in the air for as long as it takes, and only comes down when it is told on which
 * side: it falls on the pitch, bounces, and comes up to the player to show it.
 */
export class Coin extends UIElement<CoinEvents> {
  private readonly _canvas = createNode('canvas', { class: 'coin-view' });
  private readonly _reliefUrl: string;
  private readonly _places: Places = { hero: new Vec3(), top: new Vec3(), pitch: new Vec3() };
  private readonly _pose: Pose = { position: new Vec3(), quaternion: new Quat() };
  private _view!: CoinView;
  private _side: Side = 'heads';
  private _move: Move = sway(this._side, this._places);
  private _moveStart = performance.now();
  private _moveTime = 0;
  /** Ends whatever `landOn` is waiting for. */
  private _next: (() => void) | null = null;
  private _fast = false;
  private _camera = 0;
  private _climb = 0;
  private _lastFrame = performance.now();
  private _lightTimer = 0;

  constructor(reliefUrl: string) {
    super(createNode('div', { class: 'coin' }));
    this._reliefUrl = reliefUrl;
    const rays = [drawRays({ color: '#b64dff', every: 40, solid: 5, soft: 5 }), drawRays({ color: '#ffd45e', every: 36, solid: 4, soft: 5 })];
    this.root.append(createNode('div', { class: 'coin-glow' }), createNode('div', { class: 'coin-rays' }, rays));
  }

  /** Fails if a picture does not arrive. */
  async load(): Promise<void> {
    const view = await this._createView();
    await view.load();
    this._view = view;
    this.root.append(view.root);
  }

  /** Starts drawing. It has to be in the page already, because it takes its size from there. */
  start(): void {
    const layout = () => this._layout();
    new ResizeObserver(layout).observe(this.root.parentElement!);
    window.addEventListener('resize', layout);
    layout();

    // A phone can take the graphics card away from a page in the background. Everything has to be
    // made again when it gives it back, but the coin carries on from the pose it has.
    this._canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    this._canvas.addEventListener('webglcontextrestored', () => {
      void this.load().then(layout);
    });

    const draw = (now: number) => {
      this._advance(now);
      this._moveCamera(now);
      this._view.draw(this._pose, this._camera);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /** Lights up for a moment after a win, or loses its light after a loss until the next flip. */
  react(won: boolean): void {
    this.root.classList.add(won ? 'has-won' : 'has-lost');
    if (won) this._lightTimer = window.setTimeout(() => this.root.classList.remove('has-won'), WIN_LIGHT_MS);
  }

  /** Goes up and spins until it is told where to land. */
  spin(fast: boolean): void {
    clearTimeout(this._lightTimer);
    this.root.classList.remove('has-won', 'has-lost');
    this._fast = fast;
    this._begin(rise(this._pose, this._side, this._places));
  }

  /** Shows the rest of this flip in a hurry, from wherever it is. It changes the time, never the result. */
  hurry(): void {
    this._fast = true;
    this._next?.();
  }

  /** Comes down on that side. Resolves when the player has it in front. */
  async landOn(side: Side): Promise<void> {
    const before = this._side;
    while (this._moveTime < SHORTEST_FLIGHT_MS[this._fast ? 'fast' : 'normal']) await this._pause(20);
    const angle = spunAngle(before, this._moveTime);
    this._side = side;
    if (this._fast) {
      await this._play(catchInTheAir(this._pose, angle, side, this._places, CATCH_MS));
    } else {
      const yaw = (Math.random() - 0.5) * 70;
      await this._play(fall(this._pose, angle, side, yaw, this._places));
      if (!this._fast) await this._play(lift(this._pose, side, this._places, LIFT_MS.normal));
      // Asked to hurry on the way, so it goes straight to the player from where it was.
      if (this._fast) await this._play(lift(this._pose, side, this._places, LIFT_MS.fast));
    }
    this._begin(sway(side, this._places));
  }

  /**
   * There is no result. The coin fades out in the air and comes back as it was before the flip,
   * because coming down on a side would look like one.
   */
  async cancelSpin(): Promise<void> {
    const fade = this._view.root.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: 'forwards' });
    await fade.finished;
    this._begin(sway(this._side, this._places));
    await this._view.root.animate({ opacity: [0, 1] }, { duration: FADE_MS }).finished;
    fade.cancel();
  }

  /** Very few devices need the coin made of CSS, so only they download it. */
  private async _createView(): Promise<CoinView> {
    if (CoinScene.canDrawOn(this._canvas)) return new CoinScene(this._canvas, this._reliefUrl);
    const { CssCoin } = await import('./CssCoin.ts');
    return new CssCoin();
  }

  private _begin(move: Move): void {
    this._move = move;
    this._moveStart = performance.now();
    this._moveTime = 0;
  }

  /** Resolves when the movement ends, or before that if the player is in a hurry. */
  private _play(move: Move): Promise<void> {
    this._begin(move);
    return new Promise((done) => { this._next = done; });
  }

  private _pause(ms: number): Promise<void> {
    return new Promise((done) => setTimeout(done, ms));
  }

  private _advance(now: number): void {
    const { duration, hits = [] } = this._move;
    const time = Math.min(duration, Math.max(0, now - this._moveStart));
    for (const { at, strength } of hits) if (at > this._moveTime && at <= time) this.emit('hit', strength);
    this._moveTime = time;
    this._move.pose(this._pose, time);
    if (time === duration) this._next?.();
  }

  private _moveCamera(now: number): void {
    const camera = follow(this._camera, this._pose, this._places, now - this._lastFrame);
    this._lastFrame = now;
    if (camera === this._camera) return;
    this._camera = camera;
    this.emit('camera', camera * this._climb);
  }

  /** CSS decides where the view is and how big the coin looks. The drawing follows. */
  private _layout(): void {
    const view = this._view.root.getBoundingClientRect();
    const { x, y, width, height, bottom } = this.root.parentElement!.getBoundingClientRect();
    const stage = { x: x - view.x, y: y - view.y, width, height };
    this._climb = isCalm ? 0 : window.innerHeight * CLIMB;
    const radius = this.root.offsetWidth / 2;
    // In the centre circle of the picture, and never over the controls, not even when it bounces.
    const landing = Math.min(window.innerHeight * CENTER_CIRCLE, bottom - radius * 0.5) - view.y;
    this._view.layout(frame(this._places, view, stage, radius, landing, this._climb), this._places.pitch);
  }
}
