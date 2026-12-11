import type { Round } from '../net/protocol.ts';
import type { LoggedRound } from '../RoundLog.ts';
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

/**
 * The last results, in a strip next to the balance, and every kept one in a list on a tap. It shows
 * rounds the server sent and the player has already seen. It never decides anything about them.
 */
export class RoundHistory<TRound extends Round> extends UIElement {
  /** The list, over the game. The game puts it in the page, under its alerts. */
  readonly panel: HTMLElement;
  private readonly _texts: HistoryTexts;
  private readonly _name: (round: TRound) => string;
  private readonly _list: HTMLElement;
  private readonly _close: HTMLButtonElement;
  private _entries: readonly LoggedRound<TRound>[] = [];
  private _newest: string | null = null;
  private _hasShown = false;

  constructor({ texts, name }: RoundHistoryOptions<TRound>) {
    const strip = createNode('button', { class: 'history' });
    strip.type = 'button';
    strip.title = texts.title;
    strip.setAttribute('aria-label', texts.title);
    strip.hidden = true;
    super(strip);
    this._texts = texts;
    this._name = name;

    this._list = createNode('ol', { class: 'history-list' });
    this._close = createNode('button', { text: texts.close });
    this._close.type = 'button';
    const box = createNode('div', { class: 'alert-box history-box' }, [
      createNode('h2', { text: texts.title }),
      createNode('p', { class: 'history-note', text: texts.note }),
      this._list,
      createNode('div', { class: 'alert-actions' }, [this._close]),
    ]);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', texts.title);
    this.panel = createNode('div', { class: 'alert history-panel' }, [box]);
    this.panel.hidden = true;

    strip.addEventListener('click', () => this._open());
    this._close.addEventListener('click', () => this._shut());
    // A tap outside the list closes it too, and so does Escape.
    this.panel.addEventListener('click', (event) => { if (event.target === this.panel) this._shut(); });
    this.panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') this._shut(); });
  }

  /** The kept rounds, newest first. A round that arrives while the page is open comes in with a little bounce. */
  show(entries: readonly LoggedRound<TRound>[]): void {
    const newest = entries[0]?.round.id ?? null;
    const isNew = this._hasShown && newest !== null && newest !== this._newest;
    this._entries = entries;
    this._newest = newest;
    this._hasShown = true;
    this.root.hidden = entries.length === 0;
    this.root.replaceChildren(...entries.slice(0, IN_STRIP).map(({ round }, index) => {
      const chip = this._chip(round);
      if (index === 0 && isNew) chip.classList.add('is-new');
      return chip;
    }));
    if (!this.panel.hidden) this._renderList();
  }

  private _open(): void {
    this._renderList();
    this.panel.hidden = false;
    this._list.scrollTop = 0;
    this._close.focus({ preventScroll: true });
  }

  private _shut(): void {
    this.panel.hidden = true;
    this.root.focus({ preventScroll: true });
  }

  private _chip(round: TRound): HTMLElement {
    const chip = createNode('i', { class: round.payout > 0 ? 'history-chip is-win' : 'history-chip', text: this._name(round).charAt(0) });
    chip.setAttribute('aria-hidden', 'true');
    return chip;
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
        this._chip(round),
        createNode('span', {}, [createNode('b', { text: this._name(round) }), createNode('small', { text: time.format(at) })]),
      ]),
      createNode('span', { text: formatMoney(round.bet) }),
      createNode('span', { text: formatMultiplier(round.multiplier) }),
      createNode('span', { class: round.payout > 0 ? 'is-win' : 'is-loss', text: formatMoney(round.payout) }),
    ]));
    this._list.replaceChildren(head, ...rows);
  }
}
