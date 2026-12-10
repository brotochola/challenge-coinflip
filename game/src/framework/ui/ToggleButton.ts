import { createNode, UIElement } from './UIElement.ts';

/** A round button that stays on or off, with an icon and no text. */
export class ToggleButton extends UIElement<{ change: boolean }> {
  private _on: boolean;

  /** `icon` is SVG markup. `label` is what a screen reader says. */
  constructor(label: string, icon: string, on: boolean) {
    const button = createNode('button', { class: 'toggle', html: icon });
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    super(button);
    this._on = on;
    this._render();
    button.addEventListener('click', () => {
      this._on = !this._on;
      this._render();
      this.emit('change', this._on);
    });
  }

  get isOn(): boolean {
    return this._on;
  }

  private _render(): void {
    this.root.setAttribute('aria-pressed', String(this._on));
  }
}
