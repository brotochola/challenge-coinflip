import { createNode, UIElement } from '../framework/ui/UIElement.ts';
import type { Side } from './CoinRound.ts';
import { landingEasing, planLanding } from './coinMotion.ts';

const SPIN_SPEED = 1.08; // Degrees per millisecond: three turns per second.
const RISE_MS = 320;
const HOVER_MS = 700;
/** With a fast answer the coin would come down before it finished going up. */
const SHORTEST_FLIGHT_MS = 600;
const LANDING_MS = 900;
const FADE_MS = 220;
/** As long as the message that comes with it. Light that never stops only uses up the battery. */
const WIN_LIGHT_MS = 4_000;

/** Dark discs stacked between the two faces. Seen from the side, they are the thickness of the coin. */
const EDGE_DISCS = 7;

/** At rest the coin leans back a little, so that its edge shows and it does not look like a flat picture. */
const LEAN = 12;
const turned = (angle: number) => `rotateX(${angle + LEAN}deg)`;

/** The coin at a height, from 0 (resting) to 1 (the top). `--rise` is the space the layout has above it. */
const coinAt = (height: number) =>
  `translateY(calc(var(--rise) * ${-height})) rotate(${-9 * height}deg) scale(${1 - 0.14 * height})`;
const shadowAt = (height: number) => ({ transform: `scale(${1 - 0.45 * height})`, opacity: 1 - 0.65 * height });

/**
 * The coin: two pictures, back to back, turned in 3D by the browser.
 *
 * It spins for as long as it takes and only stops when it is told on which side. CSS gives it its
 * size and its place, and all distances here are relative to them, so it can be resized in the air.
 * The movement runs in the browser's compositor: it stays smooth even if this code is busy.
 *
 * The flip also runs with "reduce motion" on. It is not decoration, it is how the player gets the
 * result, and many PCs report that setting only because Windows has its window effects turned off.
 */
export class Coin extends UIElement {
  private readonly _faces: HTMLImageElement[];
  private readonly _body: HTMLElement;
  private readonly _flight: HTMLElement;
  private readonly _shadow = createNode('div', { class: 'coin-shadow' });
  private _restAngle = 0;
  private _lightTimer = 0;
  private _spin: Animation | null = null;
  /** Going up and staying there. */
  private _airborne: Animation[] = [];

  constructor(images: Record<Side, string>) {
    super(createNode('div', { class: 'coin' }));
    this._faces = (['heads', 'tails'] as const).map((side) => {
      const image = createNode('img', { class: `coin-face coin-${side}` });
      image.src = images[side];
      image.alt = '';
      return image;
    });
    const edge = Array.from({ length: EDGE_DISCS }, (_, index) => {
      const disc = createNode('div', { class: 'coin-edge' });
      disc.style.setProperty('--depth', String(index / (EDGE_DISCS - 1) - 0.5));
      return disc;
    });
    this._body = createNode('div', { class: 'coin-body' }, [createNode('div', { class: 'coin-rim' }), ...edge, ...this._faces]);
    this._flight = createNode('div', { class: 'coin-flight' }, [this._body]);
    this.root.append(
      createNode('div', { class: 'coin-glow' }),
      createNode('div', { class: 'coin-rays' }),
      this._shadow,
      this._flight,
    );
  }

  /** Resolves when the pictures can be drawn. Showing the coin before that would show half a coin. */
  async load(): Promise<void> {
    await Promise.all(this._faces.map((face) => face.decode()));
  }

  /** Lights up for a moment after a win, or loses its light after a loss until the next flip. */
  react(won: boolean): void {
    this.root.classList.add(won ? 'has-won' : 'has-lost');
    if (won) this._lightTimer = window.setTimeout(() => this.root.classList.remove('has-won'), WIN_LIGHT_MS);
  }

  /** Goes up and spins until it is told where to land. */
  spin(): void {
    clearTimeout(this._lightTimer);
    this.root.classList.remove('has-won', 'has-lost');
    this._spin = this._body.animate(
      { transform: [turned(this._restAngle), turned(this._restAngle + 360)] },
      { duration: 360 / SPIN_SPEED, iterations: Infinity },
    );
    const rise = { duration: RISE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)', fill: 'forwards' } as const;
    const hover = { duration: HOVER_MS, delay: RISE_MS, easing: 'ease-in-out', iterations: Infinity, direction: 'alternate' } as const;
    this._airborne = [
      this._flight.animate({ transform: [coinAt(0), coinAt(1)] }, rise),
      this._flight.animate({ transform: [coinAt(1), coinAt(0.86)] }, hover),
      this._shadow.animate([shadowAt(0), shadowAt(1)], rise),
      this._shadow.animate([shadowAt(1), shadowAt(0.86)], hover),
    ];
  }

  /** Comes down on that side, from whatever angle and height it has. Resolves when it is at rest. */
  async landOn(side: Side): Promise<void> {
    const spin = this._spin;
    if (spin === null) throw new Error('The coin has to be in the air to land');

    const flown = Number(spin.currentTime ?? 0);
    if (flown < SHORTEST_FLIGHT_MS) await new Promise((done) => setTimeout(done, SHORTEST_FLIGHT_MS - flown));

    // Both animations are given the same moment, so there is no frame between the end of one and the
    // start of the other in which the coin could jump.
    const now = document.timeline.currentTime;
    const angle = this._restAngle + Number(spin.currentTime ?? 0) * SPIN_SPEED;
    const landing = planLanding(angle, side, SPIN_SPEED, LANDING_MS);
    const turn = this._body.animate(
      { transform: [turned(angle), turned(landing.to)] },
      { duration: LANDING_MS, easing: landingEasing(landing), fill: 'forwards' },
    );

    // Falls, touches down with the last half turn still to go, and bounces twice.
    const heights = [0, 0.2, 0, 0.05, 0];
    const offsets = [0.5, 0.68, 0.84, 0.92, 1];
    const easings = ['ease-out', 'ease-in', 'ease-out', 'ease-in', 'linear'];
    const path = (at: (height: number) => Keyframe) =>
      heights.map((height, index) => ({ ...at(height), offset: offsets[index]!, easing: easings[index]! }));
    const coinNow = getComputedStyle(this._flight).transform;
    const { transform, opacity } = getComputedStyle(this._shadow);
    const fall = { duration: LANDING_MS, fill: 'forwards' } as const;
    const down = [
      this._flight.animate([{ transform: coinNow, easing: 'ease-in' }, ...path((height) => ({ transform: coinAt(height) }))], fall),
      this._shadow.animate([{ transform, opacity, easing: 'ease-in' }, ...path(shadowAt)], fall),
    ];
    for (const animation of [turn, ...down]) animation.startTime = now;

    await turn.finished;
    this._rest(landing.to);
    for (const animation of [turn, ...down]) animation.cancel();
  }

  /**
   * There is no result. The coin fades out in the air and comes back as it was before the flip,
   * because coming down on a side would look like one.
   */
  cancelSpin(): Promise<void> {
    return this._fadeTo(this._restAngle);
  }

  private async _fadeTo(angle: number): Promise<void> {
    const fade = this.root.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: 'forwards' });
    await fade.finished;
    this._rest(angle);
    await this.root.animate({ opacity: [0, 1] }, { duration: FADE_MS }).finished;
    fade.cancel();
  }

  private _rest(angle: number): void {
    this._restAngle = angle % 360;
    this._body.style.transform = turned(this._restAngle);
    for (const animation of this._airborne) animation.cancel();
    this._spin?.cancel();
    this._airborne = [];
    this._spin = null;
  }
}
