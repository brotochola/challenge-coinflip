import { createNode, UIElement } from '../framework/ui/UIElement.ts';
import type { Side } from './CoinRound.ts';

/** Heads or tails. One of the two is always chosen. */
export class SidePicker extends UIElement<{ change: Side }> {
  private readonly _buttons = new Map<Side, HTMLButtonElement>();
  private _side: Side;

  constructor(sides: Record<Side, { label: string; image: string }>, initial: Side) {
    super(createNode('div', { class: 'sides' }));
    this._side = initial;
    for (const side of ['heads', 'tails'] as const) {
      const image = createNode('img');
      image.src = sides[side].image;
      image.alt = '';
      const button = createNode('button', { class: 'side' }, [image, createNode('span', { text: sides[side].label })]);
      button.type = 'button';
      button.addEventListener('click', () => this._choose(side));
      this._buttons.set(side, button);
      this.root.append(button);
    }
    this._render();
  }

  get side(): Side {
    return this._side;
  }

  set side(side: Side) {
    this._choose(side);
  }

  set enabled(enabled: boolean) {
    for (const button of this._buttons.values()) button.disabled = !enabled;
  }

  /** Marks how the player's pick did. Null clears it. */
  set outcome(outcome: 'won' | 'lost' | null) {
    for (const [side, button] of this._buttons) {
      button.classList.toggle('has-won', outcome === 'won' && side === this._side);
      button.classList.toggle('has-lost', outcome === 'lost' && side === this._side);
    }
  }

  private _choose(side: Side): void {
    if (side === this._side) return;
    this.outcome = null;
    this._side = side;
    this._render();
    this.emit('change', side);
  }

  private _render(): void {
    for (const [side, button] of this._buttons) button.setAttribute('aria-pressed', String(side === this._side));
  }
}
