import { formatMoney } from './format.ts';
import { createNode, UIElement } from './UIElement.ts';

const COUNT_MS = 900;
const FAST_COUNT_MS = 300;
const WIN_STAYS_MS = 4_000;
const LOSS_STAYS_MS = 2_200;

/**
 * How the round ended, in big letters over the stage.
 *
 * A win is an event: gold, large, with the payout counting up. A loss says what came out and leaves
 * soon. It has to be clear, but it is not a moment to insist on.
 */
export class ResultPanel extends UIElement {
  private readonly _title = createNode('p', { class: 'result-title' });
  private readonly _amount = createNode('strong', { class: 'result-amount' });
  private readonly _text = createNode('p', { class: 'result-text' });
  /** What a screen reader says: the whole sentence once, and not every number of the count. */
  private readonly _spoken = createNode('p', { class: 'only-spoken' });
  private _timer = 0;
  private _frame = 0;

  constructor() {
    const root = createNode('div', { class: 'result' });
    super(root);
    for (const node of [this._title, this._amount, this._text]) node.setAttribute('aria-hidden', 'true');
    this._spoken.setAttribute('role', 'status');
    root.append(this._title, this._amount, this._text, this._spoken);
  }

  get isShown(): boolean {
    return this.root.classList.contains('is-shown');
  }

  /** Where the coins of a payout fly from. */
  get amountElement(): HTMLElement {
    return this._amount;
  }

  /** `payout` is the number the server sent, and the count always ends on it. Returns how many milliseconds the count takes. */
  showWin(title: string, payout: number, fast: boolean): number {
    const duration = fast ? FAST_COUNT_MS : COUNT_MS;
    this._show('is-win', title, WIN_STAYS_MS, `${title} ${formatMoney(payout)}`);
    this._text.textContent = '';
    this._countTo(payout, duration);
    return duration;
  }

  showLoss(title: string, text: string): void {
    this._show('is-loss', title, LOSS_STAYS_MS, `${title} ${text}`);
    this._amount.textContent = '';
    this._text.textContent = text;
  }

  hide(): void {
    clearTimeout(this._timer);
    this.root.classList.remove('is-shown');
  }

  private _show(kind: string, title: string, staysMs: number, spoken: string): void {
    clearTimeout(this._timer);
    cancelAnimationFrame(this._frame);
    this._title.textContent = title;
    this._spoken.textContent = spoken;
    this.root.className = `result ${kind} is-shown`;
    this._timer = window.setTimeout(() => this.hide(), staysMs);
  }

  private _countTo(payout: number, duration: number): void {
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const left = Math.max(0, 1 - (now - start) / duration);
      // Fast at first and slow at the end, where the player is reading the number.
      this._amount.textContent = formatMoney(payout * (1 - left ** 3));
      if (left > 0) this._frame = requestAnimationFrame(step);
    };
    this._amount.textContent = formatMoney(0);
    this._frame = requestAnimationFrame(step);
  }
}
