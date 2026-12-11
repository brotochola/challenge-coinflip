import { Stat } from './Stat.ts';
import { createButton, createNode, UIElement } from './UIElement.ts';

export type StepperOptions = {
  label: string;
  /** Every value − and + go through, from low to high. */
  steps: number[];
  value: number;
  format: (value: number) => string;
  /** What screen readers say for − and +. */
  lower: string;
  higher: string;
};

/**
 * A number chosen with − and +, one step at a time, such as a bet. The value may also be one that is
 * not a step: − and + then go to the nearest step on their side.
 */
export class Stepper extends UIElement<{ change: number }> {
  private readonly _steps: number[];
  private readonly _format: (value: number) => string;
  private readonly _stat: Stat;
  private readonly _lower: HTMLButtonElement;
  private readonly _higher: HTMLButtonElement;
  private _value: number;
  private _max = Infinity;
  private _enabled = true;

  constructor({ label, steps, value, format, lower, higher }: StepperOptions) {
    super(createNode('div', { class: 'stepper' }));
    this._steps = steps;
    this._format = format;
    this._value = value;
    this._stat = new Stat('stepper-value', label);
    this._lower = createButton({ class: 'stepper-step', text: '−' });
    this._higher = createButton({ class: 'stepper-step', text: '+' });
    this._lower.setAttribute('aria-label', lower);
    this._higher.setAttribute('aria-label', higher);
    this._lower.addEventListener('click', () => this._step(this._below()));
    this._higher.addEventListener('click', () => this._step(this._above()));
    this.root.append(this._lower, this._stat.root, this._higher);
    this._render();
  }

  get value(): number {
    return this._value;
  }

  /** Says `change` only when it is a new value. */
  set value(value: number) {
    if (value === this._value) return;
    this._value = value;
    this._render();
    this.emit('change', value);
  }

  /** + never goes past this. */
  set max(max: number) {
    this._max = max;
    this._render();
  }

  set enabled(enabled: boolean) {
    this._enabled = enabled;
    this._render();
  }

  private _below(): number | undefined {
    return this._steps.filter((step) => step < this._value).at(-1);
  }

  private _above(): number | undefined {
    return this._steps.find((step) => step > this._value && step <= this._max);
  }

  private _step(value: number | undefined): void {
    if (value !== undefined) this.value = value;
  }

  private _render(): void {
    this._stat.text = this._format(this._value);
    this._lower.disabled = !this._enabled || this._below() === undefined;
    this._higher.disabled = !this._enabled || this._above() === undefined;
  }
}
