import { createNode, UIElement } from './UIElement.ts';

export type DialogAction = { label: string; onPress?: () => void };

export type DialogOptions = {
  /** A class of its own on the dialog, for its styles. */
  name?: string;
  /** A tap outside the box, or Escape, closes it. Not for what the player has to answer. */
  dismissible?: boolean;
};

export type DialogContent = {
  title: string;
  /** What goes between the title and the buttons. */
  body: Node[];
  /** The first one is the one we expect the player to press, and it gets the focus. */
  actions: DialogAction[];
  /** `alertdialog` for what interrupts the player; screen readers announce it at once. */
  role?: 'dialog' | 'alertdialog';
};

/**
 * A box over the game, in the game's style: a title, what the dialog shows, and its buttons. Every
 * dialog extends it, so they all look, open, close and give the focus back the same way.
 */
export abstract class Dialog<TEvents = Record<never, never>> extends UIElement<TEvents> {
  /** What had the focus before it opened, to give it back when it closes. */
  private _before: HTMLElement | null = null;

  constructor({ name, dismissible = false }: DialogOptions = {}) {
    super(createNode('div', { class: name === undefined ? 'dialog' : `dialog ${name}` }));
    this.root.hidden = true;
    if (dismissible) {
      this.root.addEventListener('click', (event) => { if (event.target === this.root) this.hide(); });
      this.root.addEventListener('keydown', (event) => { if (event.key === 'Escape') this.hide(); });
    }
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  hide(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this._before?.focus({ preventScroll: true });
    this._before = null;
  }

  /** Each button closes the dialog first, and then does what it does. */
  protected open({ title, body, actions, role = 'dialog' }: DialogContent): void {
    const buttons = actions.map(({ label, onPress }) => {
      const button = createNode('button', { text: label });
      button.type = 'button';
      button.addEventListener('click', () => {
        this.hide();
        onPress?.();
      });
      return button;
    });
    const box = createNode('div', { class: 'dialog-box' }, [
      createNode('h2', { text: title }),
      ...body,
      createNode('div', { class: 'dialog-actions' }, buttons),
    ]);
    box.setAttribute('role', role);
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);
    if (this.root.hidden && document.activeElement instanceof HTMLElement) this._before = document.activeElement;
    this.root.replaceChildren(box);
    this.root.hidden = false;
    buttons[0]?.focus({ preventScroll: true });
  }
}
