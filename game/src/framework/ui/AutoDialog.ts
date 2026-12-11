import type { AutoSettings } from '../round/AutoPlay.ts';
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
    const rounds = this._choices(texts.rounds, ROUNDS, () => this._rounds, (value) => { this._rounds = value; }, (value) => value === null ? texts.endless : String(value));
    const limits = this._choices(texts.lossLimit, LIMITS_IN_BETS, () => this._limitInBets, (value) => { this._limitInBets = value; }, (value) => value === null ? texts.noLimit : (value * bet).toLocaleString('en-US'));
    const start = () => this.emit('start', { rounds: this._rounds, lossLimit: this._limitInBets === null ? null : this._limitInBets * bet });
    this.open({ title: texts.title, body: [rounds, limits], actions: [{ label: texts.start, onPress: start }, { label: texts.cancel }] });
  }

  /** One row of buttons, of which one is chosen. */
  private _choices(label: string, values: (number | null)[], current: () => number | null, choose: (value: number | null) => void, name: (value: number | null) => string): HTMLElement {
    const mark = () => buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(values[index] === current())));
    const buttons = values.map((value) => {
      const button = createNode('button', { class: 'bet-shortcut', text: name(value) });
      button.type = 'button';
      button.addEventListener('click', () => {
        choose(value);
        mark();
      });
      return button;
    });
    mark();
    const options = createNode('div', { class: 'auto-options' }, buttons);
    options.setAttribute('aria-label', label);
    return createNode('div', { class: 'auto-group' }, [createNode('span', { class: 'label', text: label }), options]);
  }
}
