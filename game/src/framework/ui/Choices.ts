import { createButton, createNode, UIElement } from './UIElement.ts';

export type Choice<T> = {
  value: T;
  label: string;
  /** A picture before the label. */
  image?: string;
};

export type ChoicesOptions<T> = {
  choices: Choice<T>[];
  value: T;
  /** What the row is, for screen readers. */
  label: string;
  /** Classes of the row and of each button, for how they look. The default is a row of pills. */
  names?: { row: string; choice: string };
};

/**
 * One of a few values, each a button, and the chosen one pressed. The value may also be one that has
 * no button, such as a bet reached with + and −: then none is pressed.
 */
export class Choices<T> extends UIElement<{ change: T }> {
  private readonly _buttons: { value: T; button: HTMLButtonElement }[];
  private _value: T;
  private _enabled = true;
  private _isAllowed: (value: T) => boolean = () => true;

  constructor({ choices, value, label, names = { row: 'choices', choice: 'choice' } }: ChoicesOptions<T>) {
    super(createNode('div', { class: names.row }));
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', label);
    this._value = value;
    this._buttons = choices.map((choice) => {
      const content: Node[] = [];
      if (choice.image !== undefined) {
        const image = createNode('img');
        image.src = choice.image;
        image.alt = '';
        content.push(image);
      }
      content.push(createNode('span', { text: choice.label }));
      const button = createButton({ class: names.choice }, content);
      button.addEventListener('click', () => { this.value = choice.value; });
      return { value: choice.value, button };
    });
    this.root.append(...this._buttons.map(({ button }) => button));
    this._render();
  }

  get value(): T {
    return this._value;
  }

  /** Says `change` only when it is a new value. */
  set value(value: T) {
    if (value === this._value) return;
    this._value = value;
    this._render();
    this.onChange(value);
    this.emit('change', value);
  }

  set enabled(enabled: boolean) {
    this._enabled = enabled;
    this._render();
  }

  /** Only the values this lets through can be chosen, such as the bets the balance covers. */
  allow(isAllowed: (value: T) => boolean): void {
    this._isAllowed = isAllowed;
    this._render();
  }

  /** Each value with its button, for what extends it. */
  protected get buttons(): readonly { value: T; button: HTMLButtonElement }[] {
    return this._buttons;
  }

  /** For what extends it: the value has just changed. */
  protected onChange(_value: T): void {}

  private _render(): void {
    for (const { value, button } of this._buttons) {
      button.disabled = !this._enabled || !this._isAllowed(value);
      button.setAttribute('aria-pressed', String(value === this._value));
    }
  }
}
