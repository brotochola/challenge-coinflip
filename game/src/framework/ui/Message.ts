import { createNode, UIElement } from './UIElement.ts';

/**
 * One line of text over the stage. A banner stays while something lasts, a toast leaves on its own,
 * and a hint says what to do next.
 */
export class Message extends UIElement {
  private _timer = 0;

  constructor(kind: 'banner' | 'toast' | 'hint') {
    super(createNode('div', { class: kind }));
    // Screen readers announce it without taking the focus away from the controls.
    this.root.setAttribute('role', 'status');
  }

  show(text: string, forMs?: number): void {
    clearTimeout(this._timer);
    this.root.textContent = text;
    this.root.classList.add('is-shown');
    if (forMs !== undefined) this._timer = window.setTimeout(() => this.hide(), forMs);
  }

  hide(): void {
    clearTimeout(this._timer);
    this.root.classList.remove('is-shown');
  }
}
