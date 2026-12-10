import { createNode, UIElement } from './UIElement.ts';

export type Alert = {
  title: string;
  text: string;
  /** The first one is the one we expect the player to press. */
  actions: { label: string; onPress?: () => void }[];
};

/** Our own alert, in the game's style. For what the player has to read before going on. */
export class AlertDialog extends UIElement {
  constructor() {
    super(createNode('div', { class: 'alert' }));
    this.root.hidden = true;
  }

  show({ title, text, actions }: Alert): void {
    const buttons = actions.map(({ label, onPress }) => {
      const button = createNode('button', { text: label });
      button.type = 'button';
      button.addEventListener('click', () => {
        this.hide();
        onPress?.();
      });
      return button;
    });
    const box = createNode('div', { class: 'alert-box' }, [
      createNode('h2', { text: title }),
      createNode('p', { text }),
      createNode('div', { class: 'alert-actions' }, buttons),
    ]);
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-label', title);
    this.root.replaceChildren(box);
    this.root.hidden = false;
    buttons[0]?.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
  }
}
