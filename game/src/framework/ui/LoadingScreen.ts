import { createNode } from './UIElement.ts';

/** Enough for everything to fade. */
const LEAVE_MS = 400;
/** How full the bar is when this code starts to run. On a slow phone, waiting for the script is most of the load. */
const SCRIPT_PART = 0.7;

/**
 * What the player sees until the game can be played. Its markup is in the HTML and it starts moving
 * on its own, because most of the wait on a slow phone is for the script that would draw it.
 *
 * It ends in a Play button, at the moment the game is ready and not one later. That tap is what lets
 * a browser make sound, so the ground can be heard from the start and not only from the first flip.
 */
export class LoadingScreen {
  private readonly _root: HTMLElement;
  private readonly _bar: HTMLElement;
  private readonly _fill: HTMLElement;
  private readonly _startLabel: string;
  private _progress = 0;
  private _isDone = false;
  private _isStarted = false;
  private _onStart: () => void = () => {};
  /** Resolves when the player presses Play. */
  readonly started: Promise<void>;

  constructor(root: HTMLElement, startLabel: string) {
    this._root = root;
    this._startLabel = startLabel;
    this._bar = root.querySelector<HTMLElement>('.loading-bar')!;
    this._fill = this._bar.querySelector<HTMLElement>('i')!;
    this.started = new Promise((resolve) => { this._onStart = resolve; });
    // From here on the bar shows what has really been loaded, starting from wherever it got to.
    const { transform } = getComputedStyle(this._fill);
    this._fill.style.animation = 'none';
    this._fill.style.transform = transform;
    this._fill.getBoundingClientRect();
    this._render(0);
  }

  /** The player has pressed Play, and the game is in front of them. */
  get isStarted(): boolean {
    return this._isStarted;
  }

  /** How much of what the first bet needs is ready, from 0 to 1. It never goes back, and at 1 Play takes the bar's place. */
  set progress(part: number) {
    if (this._isDone || part <= this._progress) return;
    this._progress = part;
    this._render(part);
    if (part < 1) return;
    this._isDone = true;
    this._offerStart();
  }

  /** Why it is taking long. */
  say(text: string): void {
    this._root.querySelector('.loading-text')!.textContent = text;
  }

  private _offerStart(): void {
    const button = createNode('button', { class: 'main-button loading-start', text: this._startLabel });
    button.type = 'button';
    this._bar.replaceWith(button);
    // Enter or Space starts it too.
    button.focus({ preventScroll: true });
    button.addEventListener('click', () => {
      this._isStarted = true;
      document.documentElement.classList.remove('is-loading');
      setTimeout(() => this._root.remove(), LEAVE_MS);
      this._onStart();
    }, { once: true });
  }

  private _render(part: number): void {
    const filled = SCRIPT_PART + (1 - SCRIPT_PART) * part;
    this._fill.style.transform = `scaleX(${filled})`;
    this._bar.setAttribute('aria-valuenow', String(Math.round(filled * 100)));
  }
}
