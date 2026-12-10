import { Quaternion, Vector3 } from 'three';
import { createNode, UIElement } from '../framework/ui/UIElement.ts';
import type { Side } from './CoinRound.ts';
import { CoinScene, FLOOR_NORMAL, FLOOR_TILT, HALF_THICKNESS } from './coinScene.ts';
import type { FaceMaps } from './coinScene.ts';
import { planLanding } from './coinMotion.ts';

const SPIN_SPEED = 1.08; // Degrees per millisecond: three turns per second.
const RISE_MS = 420;
const SHORTEST_FLIGHT_MS = 650;
const FALL_MS = 430;
/** Two bounces: how long each one takes and how high it goes, in coin radiuses. */
const BOUNCES = [{ ms: 300, height: 0.55 }, { ms: 170, height: 0.13 }];
const WOBBLE_MS = 420;
const REST_ON_FLOOR_MS = 90;
const LIFT_MS = 620;
const FADE_MS = 220;
const WIN_LIGHT_MS = 4_000;

/** From lying on the pitch to facing the player. */
const STAND_UP = 90 - (FLOOR_TILT * 180) / Math.PI;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const easeOut = (u: number) => 1 - (1 - u) ** 3;
const easeInOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
/** Goes a little past the end and comes back. */
const overshoot = (u: number) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;

/**
 * The coin: thrown up, it spins until the server answers, falls on the pitch on the side it is told,
 * and comes up to the player to show it.
 */
export class Coin extends UIElement {
  private readonly _canvas = createNode('canvas', { class: 'coin-canvas' });
  private readonly _scene = new CoinScene(this._canvas);
  private readonly _faces: Record<Side, FaceMaps>;
  private readonly _turn = new Quaternion();
  /** Sets the pose of the coin for a moment, in milliseconds. */
  private _pose: (now: number) => void = () => {};
  private _angle = 0;
  private _flightStart = 0;
  private _lightTimer = 0;

  constructor(faces: Record<Side, FaceMaps>) {
    super(createNode('div', { class: 'coin' }));
    this._faces = faces;
    this.root.append(createNode('div', { class: 'coin-glow' }), createNode('div', { class: 'coin-rays' }), this._canvas);
  }

  async load(): Promise<void> {
    await this._scene.load(this._faces);
  }

  /** To be called once it is in the page, because it needs to know its size. */
  start(): void {
    const layout = () => this._layout();
    new ResizeObserver(layout).observe(this.root.parentElement!);
    window.addEventListener('resize', layout);
    layout();
    this._showToPlayer(performance.now());
    const frame = (now: number) => {
      this._pose(now);
      this._scene.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  react(won: boolean): void {
    this.root.classList.add(won ? 'has-won' : 'has-lost');
    if (won) this._lightTimer = window.setTimeout(() => this.root.classList.remove('has-won'), WIN_LIGHT_MS);
  }

  spin(): void {
    clearTimeout(this._lightTimer);
    this.root.classList.remove('has-won', 'has-lost');
    const { coin, places } = this._scene;
    const start = performance.now();
    const from = coin.position.clone();
    const turnFrom = coin.quaternion.clone();
    const angle = this._angle;
    this._flightStart = start;
    this._pose = (now) => {
      const time = Math.max(0, now - start);
      const up = Math.min(1, time / RISE_MS);
      coin.position.lerpVectors(from, places.top, easeOut(up));
      if (up === 1) coin.position.y += Math.sin((time - RISE_MS) / 260) * 0.09;
      this._angle = angle + time * SPIN_SPEED;
      this._orient(this._angle, 0, -9 * easeOut(up));
      // At rest it was swaying. It starts from that exact pose.
      if (time < 120) coin.quaternion.slerpQuaternions(turnFrom, coin.quaternion.clone(), time / 120);
      this._scene.height = coin.position.y - places.floor.y;
    };
  }

  async landOn(side: Side): Promise<void> {
    const flown = performance.now() - this._flightStart;
    if (flown < SHORTEST_FLIGHT_MS) await new Promise((done) => setTimeout(done, SHORTEST_FLIGHT_MS - flown));
    await this._fall(side);
    await this._liftToPlayer();
    this._showToPlayer(performance.now());
  }

  async cancelSpin(): Promise<void> {
    const fade = this.root.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: 'forwards' });
    await fade.finished;
    this._angle = Math.round(this._angle / 360) * 360;
    this._showToPlayer(performance.now());
    await this.root.animate({ opacity: [0, 1] }, { duration: FADE_MS }).finished;
    fade.cancel();
  }

  /** Down to the pitch, two bounces and a wobble. It ends flat, with that side up. */
  private _fall(side: Side): Promise<void> {
    const { coin, places } = this._scene;
    const from = coin.position.clone();
    const roll = -9;
    const yaw = (Math.random() - 0.5) * 70;
    const angle = this._angle;
    const turning = FALL_MS + BOUNCES.reduce((sum, { ms }) => sum + ms, 0);
    const landing = planLanding(angle + STAND_UP, side, SPIN_SPEED, turning);
    const distance = landing.to - STAND_UP - angle;
    const speed = landing.push * 3;

    return this._play(turning + WOBBLE_MS + REST_ON_FLOOR_MS, (time) => {
      // The same curve as landingEasing: it leaves at the speed of the spin and ends stopped.
      const u = Math.min(1, time / turning);
      this._angle = angle + distance * (speed * u * (1 - u) ** 2 + 3 * u * u * (1 - u) + u ** 3);
      const fallen = Math.min(1, time / FALL_MS);
      this._orient(this._angle, yaw * u, roll * (1 - fallen));

      const wobble = Math.min(1, Math.max(0, (time - turning + 110) / (WOBBLE_MS + 110)));
      if (wobble > 0 && wobble < 1) {
        const lean = radians(13) * (1 - wobble) ** 1.6 * Math.min(1, wobble * 5);
        const around = 5 * wobble + 9 * wobble ** 2;
        const axis = new Vector3(Math.cos(around), 0, Math.sin(around)).applyQuaternion(new Quaternion().setFromUnitVectors(Y, FLOOR_NORMAL));
        coin.quaternion.premultiply(this._turn.setFromAxisAngle(axis, lean));
      }

      // How far its centre is from the pitch when it is touching it, for the way it is leaning now.
      const flat = Math.abs(Z.clone().applyQuaternion(coin.quaternion).dot(FLOOR_NORMAL));
      const touching = Math.sqrt(1 - Math.min(1, flat) ** 2) + HALF_THICKNESS * flat;
      const start = from.clone().sub(places.floor);
      const drop = start.dot(FLOOR_NORMAL);
      const aside = start.addScaledVector(FLOOR_NORMAL, -drop);
      let height = fallen < 1 ? Math.max(touching, drop * (1 - fallen ** 2)) : touching;
      let since = time - FALL_MS;
      for (const bounce of BOUNCES) {
        if (since > 0 && since < bounce.ms) height += (bounce.height * 4 * since * (bounce.ms - since)) / bounce.ms ** 2;
        since -= bounce.ms;
      }
      coin.position.copy(places.floor).addScaledVector(FLOOR_NORMAL, height).addScaledVector(aside, 1 - fallen);
      this._scene.height = height;
    });
  }

  private _liftToPlayer(): Promise<void> {
    const { coin, places } = this._scene;
    const from = coin.position.clone();
    const turnFrom = coin.quaternion.clone();
    this._angle += STAND_UP;
    const facing = new Quaternion().setFromAxisAngle(X, radians(this._angle));
    return this._play(LIFT_MS, (time) => {
      const u = time / LIFT_MS;
      coin.position.lerpVectors(from, places.hero, overshoot(u));
      coin.quaternion.slerpQuaternions(turnFrom, facing, easeInOut(u));
      this._scene.height = coin.position.y - places.floor.y;
    });
  }

  /** Still, but alive: it sways a little, and the lights run over the metal. */
  private _showToPlayer(start: number): void {
    const { coin, places } = this._scene;
    this._pose = (now) => {
      const time = Math.max(0, now - start) / 1000;
      const swing = Math.min(1, time / 1.2);
      coin.position.copy(places.hero);
      this._orient(this._angle, 0, 0);
      coin.quaternion.premultiply(this._turn.setFromAxisAngle(Y, radians(17) * Math.sin(time * 1.15) * swing));
      coin.quaternion.premultiply(this._turn.setFromAxisAngle(X, radians(7) * Math.sin(time * 0.8) * swing));
      this._scene.height = coin.position.y - places.floor.y;
    };
  }

  /** Runs a movement to its end. */
  private _play(duration: number, move: (time: number) => void): Promise<void> {
    const start = performance.now();
    return new Promise((done) => {
      this._pose = (now) => {
        const time = Math.min(duration, Math.max(0, now - start));
        move(time);
        if (time === duration) done();
      };
    });
  }

  /** `angle` is the flip, `yaw` turns it on the pitch, and `roll` tilts the axis it flips around. */
  private _orient(angle: number, yaw: number, roll: number): void {
    const { quaternion } = this._scene.coin;
    quaternion.setFromAxisAngle(X, radians(angle));
    if (roll !== 0) quaternion.premultiply(this._turn.setFromAxisAngle(Z, radians(roll)));
    if (yaw !== 0) quaternion.premultiply(this._turn.setFromAxisAngle(FLOOR_NORMAL, radians(yaw)));
  }

  private _layout(): void {
    const stage = this.root.parentElement!.getBoundingClientRect();
    const radius = this.root.offsetWidth / 2;
    const own = this.root.getBoundingClientRect();
    // The canvas covers the window, so the coin can fly over the top bar and land below the stage.
    Object.assign(this._canvas.style, { left: `${-own.left}px`, top: `${-own.top}px`, width: `${window.innerWidth}px`, height: `${window.innerHeight}px` });
    this._scene.resize(window.innerWidth, window.innerHeight, stage, radius);
  }
}
