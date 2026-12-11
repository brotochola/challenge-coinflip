import { createNode, UIElement } from './UIElement.ts';

/** A number with its name, such as the balance, the bet or what a win pays. */
export class Stat extends UIElement {
  /** The number, for what extends it to animate it. */
  protected readonly valueNode = createNode('strong');

  /** `name` is the class of the whole, for how it looks. */
  constructor(name: string, label: string, text = '') {
    super(createNode('div', { class: `stat ${name}` }, [createNode('span', { class: 'label', text: label })]));
    this.root.append(this.valueNode);
    this.text = text;
  }

  set text(text: string) {
    if (this.valueNode.textContent !== text) this.valueNode.textContent = text;
  }
}
