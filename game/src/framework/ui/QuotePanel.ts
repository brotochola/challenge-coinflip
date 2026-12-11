import type { Quote } from '../net/protocol.ts';
import { formatMoney, formatMultiplier } from './format.ts';
import { createNode, UIElement } from './UIElement.ts';

const WAITING = '…';

/** What a bet pays. Both a quote and a round say it. */
type Terms = Pick<Quote, 'bet' | 'multiplier'>;

/** The quoted multiplier and what a win would pay with it. */
export class QuotePanel extends UIElement {
  private readonly _multiplier = createNode('strong');
  private readonly _win = createNode('strong', { class: 'win' });
  private _shown: Terms | null = null;

  constructor(labels: { multiplier: string; win: string }) {
    super(createNode('div', { class: 'quote' }));
    this.root.append(
      createNode('span', { class: 'label', text: labels.multiplier }, [this._multiplier]),
      createNode('span', { class: 'label', text: labels.win }, [this._win]),
    );
    this.setQuote(null);
  }

  /** Null while there is no quote for the current bet: better nothing than an old number. */
  setQuote(quote: Terms | null): void {
    const changed = quote !== null && this._shown !== null && quote.bet === this._shown.bet && quote.multiplier !== this._shown.multiplier;
    this._shown = quote;
    this._multiplier.textContent = quote === null ? WAITING : formatMultiplier(quote.multiplier);
    // A preview, rounded to cents. What a win really pays is the payout the server sends.
    this._win.textContent = quote === null ? WAITING : formatMoney(Math.round(quote.bet * quote.multiplier * 100) / 100);
    if (changed) this.root.animate([{ backgroundColor: '#ae18ff99' }, { backgroundColor: 'transparent' }], { duration: 900 });
  }
}
