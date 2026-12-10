import { formatMoney } from './format.ts';
import { createNode, UIElement } from './UIElement.ts';

/** The balance. It jumps from one number to the next: anything in between would be a balance the server never sent. */
export class BalancePanel extends UIElement {
  private readonly _amount = createNode('strong');
  private _balance: number | null = null;

  constructor(label: string) {
    super(createNode('div', { class: 'balance' }, [createNode('span', { class: 'label', text: label })]));
    this.root.append(this._amount);
    this._amount.textContent = '–';
  }

  setBalance(balance: number): void {
    const grew = this._balance !== null && balance > this._balance;
    this._balance = balance;
    this._amount.textContent = formatMoney(balance);
    if (grew) this._amount.animate([{ transform: 'scale(1.18)', color: 'var(--gold)' }, { transform: 'scale(1)' }], { duration: 350, easing: 'ease-out' });
  }
}
