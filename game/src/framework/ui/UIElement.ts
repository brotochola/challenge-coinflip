import { Emitter } from '../Emitter.ts';

type Props = { class?: string; text?: string; html?: string };

/** Creates one DOM node. `html` is only for markup written in this repository, never for data. */
export function createNode<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, children: Node[] = []): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class !== undefined) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.html !== undefined) node.innerHTML = props.html;
  node.append(...children);
  return node;
}

/** A button that never submits a form, which a plain `<button>` would. */
export function createButton(props: Props = {}, children: Node[] = []): HTMLButtonElement {
  const button = createNode('button', props, children);
  button.type = 'button';
  return button;
}

/**
 * One control on the screen. It shows what it is given and reports what the player does. It never
 * talks to the server, and never decides anything about a bet.
 */
export abstract class UIElement<TEvents = Record<never, never>> extends Emitter<TEvents> {
  readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    super();
    this.root = root;
  }
}
