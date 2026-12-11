import { Choices } from './Choices.ts';
import { Stepper } from './Stepper.ts';
import { createNode, UIElement } from './UIElement.ts';

export type BetOptions = {
  label: string;
  /** Every amount the − and + buttons go through, from low to high. */
  steps: number[];
  /** The ones with a button of their own. */
  shortcuts: number[];
  initial: number;
};

const formatBet = (bet: number) => bet.toLocaleString('en-US');

/** The bet: − and + through every amount, and a row of the usual ones. */
export class BetSelector extends UIElement<{ change: number }> {
  private readonly _stepper: Stepper;
  private readonly _shortcuts: Choices<number>;

  constructor({ label, steps, shortcuts, initial }: BetOptions) {
    super(createNode('div', { class: 'bet' }));
    this._stepper = new Stepper({ label, steps, value: initial, format: formatBet, lower: 'Lower bet', higher: 'Higher bet' });
    this._shortcuts = new Choices({ choices: shortcuts.map((amount) => ({ value: amount, label: formatBet(amount) })), value: initial, label });
    // Each one follows the other. Only the stepper says the change, so it is said once.
    this._stepper.on('change', (bet) => {
      this._shortcuts.value = bet;
      this.emit('change', bet);
    });
    this._shortcuts.on('change', (bet) => { this._stepper.value = bet; });
    this.root.append(this._stepper.root, this._shortcuts.root);
  }

  get bet(): number {
    return this._stepper.value;
  }

  set bet(bet: number) {
    this._stepper.value = bet;
  }

  /** The player cannot pick more than this. A courtesy: the server is the one that checks it. */
  set max(max: number) {
    this._stepper.max = max;
    this._shortcuts.allow((amount) => amount <= max);
  }

  set enabled(enabled: boolean) {
    this._stepper.enabled = enabled;
    this._shortcuts.enabled = enabled;
  }
}
