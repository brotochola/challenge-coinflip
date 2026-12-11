import { isCalm } from '../calm.ts';
import { createScreenCanvas, fitScreenCanvas } from './screenCanvas.ts';

/** A bigger payout throws a few more coins, between these two. */
const FEWEST_COINS = 8;
const MOST_COINS = 16;
/** In turbo the next throw comes soon: fewer coins, and quicker. */
const FAST_SHARE = 0.6;
const GAP_MS = 70;
const FAST_GAP_MS = 40;
const FLIGHT_MS = 700;
const FAST_FLIGHT_MS = 420;
const SPARKS_PER_COIN = 4;
const SPARK_MS = 380;
const SPARK_COLORS = ['#fff', '#fff', '#ffe9a8'];
/** Coins have hard edges, and look blurred on a phone at one pixel per CSS pixel. Two is enough. */
const MAX_RATIO = 2;
/** Room around the coin, in coin sizes, for the shadow drawn into its picture. */
const GLOW_ROOM = 1.6;

type Point = { x: number; y: number };

type FlyingCoin = {
  from: Point;
  /** Where it pops out to, from where it starts, before it turns towards the balance. */
  burst: Point;
  /** How far the path bends to one side, in parts of its length. */
  bend: number;
  start: number;
  ms: number;
  /** Radians per second, and where the turn starts, so that no two coins turn together. */
  spin: number;
  phase: number;
  arrived: boolean;
};

type Spark = { x: number; y: number; speedX: number; speedY: number; start: number; color: string };

const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * Coins that fly from the payout to the balance, drawn on one canvas over the whole window.
 *
 * Each coin that arrives is reported, so that the balance can take its share of the payout then.
 * Nothing here knows any amount: the number the balance ends on is the one the server sent.
 */
export class PayoutCoins {
  readonly root = createScreenCanvas('payout-coins');
  private readonly _context = this.root.getContext('2d')!;
  private readonly _image = new Image();
  /** The coin with its shadow, drawn once for each size the window gives it. */
  private readonly _sprite = document.createElement('canvas');
  private _size = 0;
  private _ratio = 1;
  private _to: Point = { x: 0, y: 0 };
  private _target: HTMLElement | null = null;
  private _coins: FlyingCoin[] = [];
  private _sparks: Spark[] = [];
  private _onArrive: () => void = () => {};
  private _frame = 0;

  constructor(imageUrl: string) {
    this._image.src = imageUrl;
    // The picture is usually on the page already. Decoding it now keeps that work out of the win.
    this._image.decode().catch(() => {});
  }

  /** False for who asked for less motion, and while the picture of the coin is not here. */
  get canFly(): boolean {
    return !isCalm && this._image.complete && this._image.naturalWidth > 0;
  }

  /** How many coins carry `payout`. */
  countFor(payout: number, fast: boolean): number {
    const coins = Math.round(Math.min(MOST_COINS, FEWEST_COINS + 2.5 * Math.log10(Math.max(1, payout))));
    return fast ? Math.ceil(coins * FAST_SHARE) : coins;
  }

  /** Throws `count` coins from `from` to `to`, and calls `onArrive` as each one gets there. */
  fly(from: HTMLElement, to: HTMLElement, count: number, fast: boolean, onArrive: () => void): void {
    this.finish();
    this._target = to;
    this._onArrive = onArrive;
    this._fit();
    const box = from.getBoundingClientRect();
    const distance = Math.hypot(this._to.x - (box.left + box.width / 2), this._to.y - (box.top + box.height / 2));
    const now = performance.now();
    const gap = fast ? FAST_GAP_MS : GAP_MS;
    const flight = fast ? FAST_FLIGHT_MS : FLIGHT_MS;
    this._coins = Array.from({ length: count }, (_, index) => {
      // Up and out of the number, to either side, before the balance pulls it in.
      const angle = between(-0.95, -0.05) * Math.PI;
      const reach = between(0.15, 0.35) * distance;
      return {
        from: { x: box.left + box.width * between(0.2, 0.8), y: box.top + box.height * between(0.25, 0.75) },
        burst: { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach },
        bend: between(-0.35, 0.35),
        start: now + index * gap,
        ms: flight * between(0.85, 1.15),
        spin: between(9, 14),
        phase: between(0, Math.PI * 2),
        arrived: false,
      };
    });
    window.addEventListener('resize', this._fit);
    this._frame = requestAnimationFrame(this._draw);
  }

  /** Every coin still in the air gets there at once. */
  finish(): void {
    for (const coin of this._coins) if (!coin.arrived) this._onArrive();
    this._stop();
  }

  private _stop(): void {
    cancelAnimationFrame(this._frame);
    window.removeEventListener('resize', this._fit);
    this._coins = [];
    this._sparks = [];
    this._context.setTransform(1, 0, 0, 1, 0, 0);
    this._context.clearRect(0, 0, this.root.width, this.root.height);
  }

  /** The canvas, the coin and the balance follow the window, also while coins are flying. */
  private readonly _fit = (): void => {
    this._ratio = fitScreenCanvas(this.root, MAX_RATIO);
    const size = Math.min(56, Math.max(30, Math.min(window.innerWidth, window.innerHeight) * 0.085));
    const side = Math.ceil(size * GLOW_ROOM * this._ratio);
    if (size !== this._size || side !== this._sprite.width) this._drawSprite(size, side);
    const box = this._target!.getBoundingClientRect();
    this._to = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  private _drawSprite(size: number, side: number): void {
    this._size = size;
    const coin = size * this._ratio;
    this._sprite.width = side;
    this._sprite.height = side;
    const context = this._sprite.getContext('2d')!;
    // A dark shadow: a glow would be lost over the gold of the win. A blur is slow to draw, so it is drawn
    // here once and never while the coins fly.
    context.shadowColor = '#000000b3';
    context.shadowBlur = coin * 0.25;
    context.shadowOffsetY = coin * 0.08;
    context.drawImage(this._image, (side - coin) / 2, (side - coin) / 2, coin, coin);
  }

  private readonly _draw = (now: number): void => {
    const context = this._context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.root.width, this.root.height);
    for (const coin of this._coins) {
      const progress = (now - coin.start) / coin.ms;
      if (progress < 0) continue;
      if (progress >= 1) {
        coin.arrived = true;
        this._throwSparks(now);
        this._onArrive();
      } else {
        this._drawCoin(coin, progress, now);
      }
    }
    this._coins = this._coins.filter((coin) => !coin.arrived);
    this._sparks = this._sparks.filter((spark) => now - spark.start < SPARK_MS);
    for (const spark of this._sparks) this._drawSpark(spark, now);
    if (this._coins.length > 0 || this._sparks.length > 0) this._frame = requestAnimationFrame(this._draw);
    else this._stop();
  };

  private _drawCoin(coin: FlyingCoin, progress: number, now: number): void {
    const from = coin.from;
    const to = this._to;
    // Four points of a curve: the start, the pop, a bend on the way, and the balance.
    const popX = from.x + coin.burst.x;
    const popY = from.y + coin.burst.y;
    const bendX = from.x + (to.x - from.x) * 0.45 - (to.y - from.y) * coin.bend;
    const bendY = from.y + (to.y - from.y) * 0.45 + (to.x - from.x) * coin.bend;
    // A little faster at the end, as if the balance pulled it.
    const t = progress ** 1.3;
    const u = 1 - t;
    const x = u * u * u * from.x + 3 * u * u * t * popX + 3 * u * t * t * bendX + t * t * t * to.x;
    const y = u * u * u * from.y + 3 * u * u * t * popY + 3 * u * t * t * bendY + t * t * t * to.y;
    // It grows out of the number and gets smaller as it reaches the balance.
    const scale = (1 - (1 - Math.min(1, progress / 0.15)) ** 2) * (1 - 0.35 * progress ** 3);
    // A coin that turns, seen from the front, only gets narrower and wider.
    let turn = Math.cos(coin.spin * (now - coin.start) / 1000 + coin.phase);
    if (Math.abs(turn) < 0.12) turn = turn < 0 ? -0.12 : 0.12;
    const ratio = this._ratio * scale;
    const half = (this._size * GLOW_ROOM) / 2;
    this._context.setTransform(ratio * turn, 0, 0, ratio, x * this._ratio, y * this._ratio);
    this._context.drawImage(this._sprite, -half, -half, half * 2, half * 2);
  }

  private _throwSparks(now: number): void {
    for (let index = 0; index < SPARKS_PER_COIN; index += 1) {
      const angle = between(0, Math.PI * 2);
      const speed = between(60, 160);
      this._sparks.push({
        x: this._to.x,
        y: this._to.y,
        speedX: Math.cos(angle) * speed,
        speedY: Math.sin(angle) * speed,
        start: now,
        color: SPARK_COLORS[index % SPARK_COLORS.length]!,
      });
    }
  }

  private _drawSpark(spark: Spark, now: number): void {
    const seconds = (now - spark.start) / 1000;
    const life = SPARK_MS / 1000;
    // Fast out, and slowing down until it stops as it fades.
    const travelled = seconds * (1 - seconds / (2 * life));
    const side = 2.5 * this._ratio;
    this._context.setTransform(1, 0, 0, 1, 0, 0);
    this._context.globalAlpha = 1 - seconds / life;
    this._context.fillStyle = spark.color;
    this._context.fillRect((spark.x + spark.speedX * travelled) * this._ratio - side / 2, (spark.y + spark.speedY * travelled) * this._ratio - side / 2, side, side);
    this._context.globalAlpha = 1;
  }
}
