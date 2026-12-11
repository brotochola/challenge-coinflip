/** Enough for the bar to reach the end and for everything to fade. */
const LEAVE_MS = 400;
/** How full the bar is when this code starts to run. On a slow phone, waiting for the script is most of the load. */
const SCRIPT_PART = 0.7;

/**
 * What the player sees until the game can be played. Its markup is in the HTML and it starts moving
 * on its own, because most of the wait on a slow phone is for the script that would draw it.
 */
export class LoadingScreen {
  private readonly _root: HTMLElement;
  private readonly _bar: HTMLElement;
  private readonly _fill: HTMLElement;
  private _progress = 0;
  private _isDone = false;

  constructor(root: HTMLElement) {
    this._root = root;
    this._bar = root.querySelector<HTMLElement>('.loading-bar')!;
    this._fill = this._bar.querySelector<HTMLElement>('i')!;
    // From here on the bar shows what has really been loaded, starting from wherever it got to.
    const { transform } = getComputedStyle(this._fill);
    this._fill.style.animation = 'none';
    this._fill.style.transform = transform;
    this._fill.getBoundingClientRect();
    this._render(0);
  }

  get isDone(): boolean {
    return this._isDone;
  }

  /** How much of what the first bet needs is ready, from 0 to 1. It never goes back, and at 1 the game takes its place. */
  set progress(part: number) {
    if (this._isDone || part <= this._progress) return;
    this._progress = part;
    this._render(part);
    if (part < 1) return;
    this._isDone = true;
    document.documentElement.classList.remove('is-loading');
    setTimeout(() => this._root.remove(), LEAVE_MS);
  }

  /** Why it is taking long. */
  say(text: string): void {
    this._root.querySelector('.loading-text')!.textContent = text;
  }

  private _render(part: number): void {
    const filled = SCRIPT_PART + (1 - SCRIPT_PART) * part;
    this._fill.style.transform = `scaleX(${filled})`;
    this._bar.setAttribute('aria-valuenow', String(Math.round(filled * 100)));
  }
}
