import { Choices } from './Choices.ts';
import type { ChoicesOptions } from './Choices.ts';

/**
 * What the player bets on, such as a side of the coin or a color: big buttons, with a picture if the
 * game has one. After the round, the chosen one shows how it did.
 */
export class Pick<T> extends Choices<T> {
  constructor(options: Omit<ChoicesOptions<T>, 'names'>) {
    super({ ...options, names: { row: 'picks', choice: 'pick' } });
  }

  /** Marks how the chosen one did. Null clears it, and so does choosing another. */
  set outcome(outcome: 'won' | 'lost' | null) {
    for (const { value, button } of this.buttons) {
      const chosen = value === this.value;
      button.classList.toggle('has-won', chosen && outcome === 'won');
      button.classList.toggle('has-lost', chosen && outcome === 'lost');
    }
  }

  protected override onChange(): void {
    this.outcome = null;
  }
}
