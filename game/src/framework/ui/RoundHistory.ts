import type { Round } from '../net/protocol.ts';
import type { LoggedRound } from '../RoundLog.ts';
import { Dialog } from './Dialog.ts';
import { formatMoney, formatMultiplier } from './format.ts';
import { createNode, UIElement } from './UIElement.ts';
import './history.css';

export type HistoryTexts = {
  title: string;
  /** Under the title: whose flips these are, and where they were kept. */
  note: string;
  bet: string;
  multiplier: string;
  payout: string;
  close: string;
};

type RoundHistoryOptions<TRound> = {
  texts: HistoryTexts;
  /** What came out, in a word, such as "Heads". Its first letter is the mark in the strip. */
  name: (round: TRound) => string;
};

/** How many results the strip can show. On a narrow bar it shows fewer, the newest ones. */
const IN_STRIP = 8;
const time = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** One result as a small circle: the first letter of what came out, lit if it paid. */
function chip<TRound extends Round>(round: TRound, name: (round: TRound) => string): HTMLElement {
  const node = createNode('i', { class: round.payout > 0 ? 'history-chip is-win' : 'history-chip', text: name(round).charAt(0) });
  node.setAttribute('aria-hidden', 'true');
  return node;
}

/**
 * The last results, in a strip next to the balance, and every kept one in a list on a tap. It shows
 * rounds the server sent and the player has already seen. It never decides anything about them.
 */
export class RoundHistory<TRound extends Round> extends UIElement {
  /** The list. The game puts it in the page, under its alerts. */
  readonly list: HistoryDialog<TRound>;
  private readonly _name: (round: TRound) => string;
  private _newest: string | null = null;
  private _hasShown = false;

  constructor({ texts, name }: RoundHistoryOptions<TRound>) {
    const strip = createNode('button', { class: 'history' });
    strip.type = 'button';
    strip.title = texts.title;
    strip.setAttribute('aria-label', texts.title);
    strip.hidden = true;
    super(strip);
    this._name = name;
    this.list = new HistoryDialog({ texts, name });
    strip.addEventListener('click', () => this.list.show());
  }

  /** The kept rounds, newest first. A round that arrives while the page is open comes in with a little bounce. */
  show(entries: readonly LoggedRound<TRound>[]): void {
    const newest = entries[0]?.round.id ?? null;
    const isNew = this._hasShown && newest !== null && newest !== this._newest;
    this._newest = newest;
    this._hasShown = true;
    this.root.hidden = entries.length === 0;
    this.root.replaceChildren(...entries.slice(0, IN_STRIP).map(({ round }, index) => {
      const node = chip(round, this._name);
      if (index === 0 && isNew) node.classList.add('is-new');
      return node;
    }));
    this.list.setEntries(entries);
  }
}

/** Every kept round, newest first: what came out and when, the bet, the multiplier and the payout. */
class HistoryDialog<TRound extends Round> extends Dialog {
  private readonly _texts: HistoryTexts;
  private readonly _name: (round: TRound) => string;
  private readonly _note: HTMLElement;
  private readonly _list = createNode('ol', { class: 'history-list' });
  private _entries: readonly LoggedRound<TRound>[] = [];

  constructor({ texts, name }: RoundHistoryOptions<TRound>) {
    super({ name: 'history-dialog', dismissible: true });
    this._texts = texts;
    this._name = name;
    this._note = createNode('p', { class: 'history-note', text: texts.note });
  }

  show(): void {
    this._renderList();
    this.open({ title: this._texts.title, body: [this._note, this._list], actions: [{ label: this._texts.close }] });
    this._list.scrollTop = 0;
  }

  /** A round that comes in while the list is open appears in it at once. */
  setEntries(entries: readonly LoggedRound<TRound>[]): void {
    this._entries = entries;
    if (this.isOpen) this._renderList();
  }

  private _renderList(): void {
    const { bet, multiplier, payout } = this._texts;
    const head = createNode('li', { class: 'history-row history-head' }, [
      createNode('span'),
      createNode('span', { text: bet }),
      createNode('span', { text: multiplier }),
      createNode('span', { text: payout }),
    ]);
    head.setAttribute('aria-hidden', 'true');
    const rows = this._entries.map(({ round, at }) => createNode('li', { class: 'history-row' }, [
      createNode('span', { class: 'history-what' }, [
        chip(round, this._name),
        createNode('span', {}, [createNode('b', { text: this._name(round) }), createNode('small', { text: time.format(at) })]),
      ]),
      createNode('span', { text: formatMoney(round.bet) }),
      createNode('span', { text: formatMultiplier(round.multiplier) }),
      createNode('span', { class: round.payout > 0 ? 'is-win' : 'is-loss', text: formatMoney(round.payout) }),
    ]));
    this._list.replaceChildren(head, ...rows);
  }
}
