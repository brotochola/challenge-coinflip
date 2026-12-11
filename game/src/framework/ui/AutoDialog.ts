import type { AutoSettings } from '../round/AutoPlay.ts';
import { createNode, UIElement } from './UIElement.ts';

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

/**
 * Where the player sets autoplay up: how many rounds, and how much they accept to lose. It looks like
 * the alerts, and keeps the last choice for the next time.
 */
export class AutoDialog extends UIElement<{ start: AutoSettings }> {
  private readonly _texts: AutoTexts;
  private _rounds: number | null = ROUNDS[0]!;
  private _limitInBets: number | null = null;

  constructor(texts: AutoTexts) {
    super(createNode('div', { class: 'alert auto-dialog' }));
    this._texts = texts;
    this.root.hidden = true;
  }

  /** The loss limits are shown as amounts of this bet. */
  show(bet: number): void {
    const texts = this._texts;
    const rounds = this._choices(ROUNDS, () => this._rounds, (value) => { this._rounds = value; }, (value) => value === null ? texts.endless : String(value));
    const limits = this._choices(LIMITS_IN_BETS, () => this._limitInBets, (value) => { this._limitInBets = value; }, (value) => value === null ? texts.noLimit : (value * bet).toLocaleString('en-US'));
    const start = createNode('button', { text: texts.start });
    const cancel = createNode('button', { text: texts.cancel });
    for (const button of [start, cancel]) button.type = 'button';
    start.addEventListener('click', () => {
      this.hide();
      this.emit('start', { rounds: this._rounds, lossLimit: this._limitInBets === null ? null : this._limitInBets * bet });
    });
    cancel.addEventListener('click', () => this.hide());
    const box = createNode('div', { class: 'alert-box' }, [
      createNode('h2', { text: texts.title }),
      this._group(texts.rounds, rounds),
      this._group(texts.lossLimit, limits),
      createNode('div', { class: 'alert-actions' }, [start, cancel]),
    ]);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', texts.title);
    this.root.replaceChildren(box);
    this.root.hidden = false;
    start.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
  }

  private _group(label: string, options: HTMLElement): HTMLElement {
    const title = createNode('span', { class: 'label', text: label });
    options.setAttribute('aria-label', label);
    return createNode('div', { class: 'auto-group' }, [title, options]);
  }

  /** One row of buttons, of which one is chosen. */
  private _choices(values: (number | null)[], current: () => number | null, choose: (value: number | null) => void, name: (value: number | null) => string): HTMLElement {
    const buttons = values.map((value) => {
      const button = createNode('button', { class: 'bet-shortcut', text: name(value) });
      button.type = 'button';
      button.addEventListener('click', () => {
        choose(value);
        for (const [index, other] of buttons.entries()) other.setAttribute('aria-pressed', String(values[index] === current()));
      });
      return button;
    });
    for (const [index, button] of buttons.entries()) button.setAttribute('aria-pressed', String(values[index] === current()));
    return createNode('div', { class: 'auto-options' }, buttons);
  }
}
