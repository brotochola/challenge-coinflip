import type { AutoSettings } from '../round/AutoPlay.ts';
import { Choices } from './Choices.ts';
import { Dialog } from './Dialog.ts';
import { createNode } from './UIElement.ts';

export type AutoTexts = {
  title: string;
  rounds: string;
  /** The choice of rounds without an end. */
  endless: string;
  lossLimit: string;
  noLimit: string;
  start: string;
  cancel: string;
};

const ROUNDS = [10, 25, 50, 100, null];
/** Loss limits in bets, so that each one means something at any bet. */
const LIMITS_IN_BETS = [null, 5, 10, 25];

/** Where the player sets autoplay up: how many rounds, and how much they accept to lose. It keeps the last choice for the next time. */
export class AutoDialog extends Dialog<{ start: AutoSettings }> {
  private readonly _texts: AutoTexts;
  private _rounds: number | null = ROUNDS[0]!;
  private _limitInBets: number | null = null;

  constructor(texts: AutoTexts) {
    super({ name: 'auto-dialog', dismissible: true });
    this._texts = texts;
  }

  /** The loss limits are shown as amounts of this bet. */
  show(bet: number): void {
    const texts = this._texts;
    const rounds = new Choices({
      choices: ROUNDS.map((value) => ({ value, label: value === null ? texts.endless : String(value) })),
      value: this._rounds,
      label: texts.rounds,
    });
    const limits = new Choices({
      choices: LIMITS_IN_BETS.map((value) => ({ value, label: value === null ? texts.noLimit : (value * bet).toLocaleString('en-US') })),
      value: this._limitInBets,
      label: texts.lossLimit,
    });
    rounds.on('change', (value) => { this._rounds = value; });
    limits.on('change', (value) => { this._limitInBets = value; });
    const start = () => this.emit('start', { rounds: this._rounds, lossLimit: this._limitInBets === null ? null : this._limitInBets * bet });
    this.open({
      title: texts.title,
      body: [this._field(texts.rounds, rounds.root), this._field(texts.lossLimit, limits.root)],
      actions: [{ label: texts.start, onPress: start }, { label: texts.cancel }],
    });
  }

  /** A row of choices with its name over it. */
  private _field(label: string, control: HTMLElement): HTMLElement {
    return createNode('div', { class: 'auto-field' }, [createNode('span', { class: 'label', text: label }), control]);
  }
}
