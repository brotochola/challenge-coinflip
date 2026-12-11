import { Dialog } from './Dialog.ts';
import type { DialogAction } from './Dialog.ts';
import { createNode } from './UIElement.ts';

export type Alert = {
  title: string;
  text: string;
  /** The first one is the one we expect the player to press. */
  actions: DialogAction[];
};

/** Our own alert, in the game's style. For what the player has to read before going on, so only its buttons close it. */
export class AlertDialog extends Dialog {
  show({ title, text, actions }: Alert): void {
    this.open({ title, body: [createNode('p', { text })], actions, role: 'alertdialog' });
  }
}
