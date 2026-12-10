import { createNode, UIElement } from './UIElement.ts';

export type BetOptions = {
  label: string;
  /** Every amount the − and + buttons go through, from low to high. */
  steps: number[];
  /** The ones with a button of their own. */
  shortcuts: number[];
  initial: number;
};

export class BetSelector extends UIElement<{ change: number }> {
  private readonly _steps: number[];
  private readonly _amount = createNode('strong');
  private readonly _less = createNode('button', { class: 'bet-step', text: '−' });
  private readonly _more = createNode('button', { class: 'bet-step', text: '+' });
  private readonly _shortcuts = new Map<number, HTMLButtonElement>();
  private _bet: number;
  private _max = Infinity;
  private _enabled = true;

  constructor({ label, steps, shortcuts, initial }: BetOptions) {
    super(createNode('div', { class: 'bet' }));
    this._steps = steps;
    this._bet = initial;
    this._less.setAttribute('aria-label', 'Lower bet');
    this._more.setAttribute('aria-label', 'Higher bet');
    this._less.addEventListener('click', () => this._set(this._lower()));
    this._more.addEventListener('click', () => this._set(this._higher()));
    for (const amount of shortcuts) {
      const button = createNode('button', { class: 'bet-shortcut', text: String(amount) });
      button.addEventListener('click', () => this._set(amount));
      this._shortcuts.set(amount, button);
    }
    for (const button of [this._less, this._more, ...this._shortcuts.values()]) button.type = 'button';
    const amount = createNode('div', { class: 'bet-amount' }, [createNode('span', { class: 'label', text: label }), this._amount]);
    this.root.append(
      createNode('div', { class: 'bet-row' }, [this._less, amount, this._more]),
      createNode('div', { class: 'bet-shortcuts' }, [...this._shortcuts.values()]),
    );
    this._render();
  }

  get bet(): number {
    return this._bet;
  }

  set bet(bet: number) {
    this._set(bet);
  }

  /** The player cannot pick more than this. A courtesy: the server is the one that checks it. */
  set max(max: number) {
    this._max = max;
    this._render();
  }

  set enabled(enabled: boolean) {
    this._enabled = enabled;
    this._render();
  }

  private _lower(): number | undefined {
    return this._steps.filter((step) => step < this._bet).at(-1);
  }

  private _higher(): number | undefined {
    return this._steps.find((step) => step > this._bet && step <= this._max);
  }

  private _set(bet: number | undefined): void {
    if (bet === undefined || bet === this._bet) return;
    this._bet = bet;
    this._render();
    this.emit('change', bet);
  }

  private _render(): void {
    this._amount.textContent = this._bet.toLocaleString('en-US');
    this._less.disabled = !this._enabled || this._lower() === undefined;
    this._more.disabled = !this._enabled || this._higher() === undefined;
    for (const [amount, button] of this._shortcuts) {
      button.disabled = !this._enabled || amount > this._max;
      button.setAttribute('aria-pressed', String(amount === this._bet));
    }
  }
}
