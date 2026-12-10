import { createNode, UIElement } from './UIElement.ts';

export class Button extends UIElement<{ press: void }> {
  private readonly _button: HTMLButtonElement;

  constructor(className: string, label: string) {
    const button = createNode('button', { class: className, text: label });
    button.type = 'button';
    super(button);
    this._button = button;
    button.addEventListener('click', () => this.emit('press', undefined));
  }

  set label(label: string) {
    if (this._button.textContent !== label) this._button.textContent = label;
  }

  set enabled(enabled: boolean) {
    this._button.disabled = !enabled;
  }

  /** Waiting for the server: it cannot be pressed, and it looks busy instead of forbidden. */
  set waiting(waiting: boolean) {
    this._button.classList.toggle('is-waiting', waiting);
    this._button.setAttribute('aria-busy', String(waiting));
  }
}
