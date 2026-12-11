import type { Quote } from '../net/protocol.ts';
import { formatMoney, formatMultiplier } from './format.ts';
import { Stat } from './Stat.ts';
import { createNode, UIElement } from './UIElement.ts';

const WAITING = '…';

/** What a bet pays. Both a quote and a round say it. */
type Terms = Pick<Quote, 'bet' | 'multiplier'>;

/** The quoted multiplier and what a win would pay with it. */
export class QuotePanel extends UIElement {
  private readonly _multiplier: Stat;
  private readonly _win: Stat;
  private _shown: Terms | null = null;

  constructor(labels: { multiplier: string; win: string }) {
    super(createNode('div', { class: 'quote' }));
    this._multiplier = new Stat('quote-multiplier', labels.multiplier);
    this._win = new Stat('quote-win', labels.win);
    this.root.append(this._multiplier.root, this._win.root);
    this.setQuote(null);
  }

  /** Null while there is no quote for the current bet: better nothing than an old number. */
  setQuote(quote: Terms | null): void {
    const changed = quote !== null && this._shown !== null && quote.bet === this._shown.bet && quote.multiplier !== this._shown.multiplier;
    this._shown = quote;
    this._multiplier.text = quote === null ? WAITING : formatMultiplier(quote.multiplier);
    // A preview, rounded to cents. What a win really pays is the payout the server sends.
    this._win.text = quote === null ? WAITING : formatMoney(Math.round(quote.bet * quote.multiplier * 100) / 100);
    if (changed) this.root.animate([{ backgroundColor: '#ae18ff99' }, { backgroundColor: 'transparent' }], { duration: 900 });
  }
}
