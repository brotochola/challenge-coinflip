import { formatMoney } from './format.ts';
import { createNode, UIElement } from './UIElement.ts';

/**
 * The balance. It shows the last number the server sent: a new one jumps in, and after a win it
 * walks there as the coins of the payout arrive, from the balance before to the one the server sent.
 */
export class BalancePanel extends UIElement {
  private readonly _amount = createNode('strong');
  private _balance: number | null = null;
  /** A walk in progress: where it started, and how many of its coins have arrived. */
  private _walkFrom = 0;
  private _coins = 0;
  private _arrived = 0;

  constructor(label: string) {
    super(createNode('div', { class: 'balance' }, [createNode('span', { class: 'label', text: label })]));
    this.root.append(this._amount);
    this._amount.textContent = '–';
  }

  /** The last balance the server sent, even while the number on the screen is still walking to it. */
  get balance(): number {
    return this._balance ?? 0;
  }

  /** Where the coins of a payout fly to. */
  get amountElement(): HTMLElement {
    return this._amount;
  }

  setBalance(balance: number): void {
    // The same number again, such as the push that follows the reply to an ack: nothing new to show.
    if (balance === this._balance) return;
    const grew = this._balance !== null && balance > this._balance;
    this._balance = balance;
    this._coins = 0;
    this._amount.textContent = formatMoney(balance);
    if (grew) this._bump(1.18, 350);
  }

  /** The server sent `balance`, and it arrives in `coins` coins: one share of the way with each. */
  walkTo(balance: number, coins: number): void {
    this._walkFrom = this._balance ?? 0;
    this._balance = balance;
    this._coins = coins;
    this._arrived = 0;
  }

  coinArrived(): void {
    if (this._arrived >= this._coins) return;
    this._arrived += 1;
    const isLast = this._arrived === this._coins;
    const step = (this.balance - this._walkFrom) / this._coins;
    const shown = this._walkFrom + step * this._arrived;
    // Whole numbers on the way when each coin carries at least one: easier to read than cents that change.
    this._amount.textContent = formatMoney(isLast ? this.balance : step >= 1 ? Math.round(shown) : shown);
    if (isLast) this._bump(1.18, 350);
    else this._bump(1.1, 140);
  }

  private _bump(scale: number, duration: number): void {
    this._amount.animate([{ transform: `scale(${scale})`, color: 'var(--gold)' }, { transform: 'scale(1)' }], { duration, easing: 'ease-out' });
  }
}
