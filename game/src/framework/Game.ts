import { BrowserSessionStore } from './net/SessionStore.ts';
import { openSocket } from './earlySocket.ts';
import { ServerConnection } from './net/ServerConnection.ts';
import type { ConnectionStatus } from './net/ServerConnection.ts';
import type { Round, RoundGuard } from './net/protocol.ts';
import { QuoteKeeper } from './round/QuoteKeeper.ts';
import { RoundFlow } from './round/RoundFlow.ts';
import type { FlowState, PlayOutcome } from './round/RoundFlow.ts';
import type { GameTexts } from './GameTexts.ts';
import { AlertDialog } from './ui/AlertDialog.ts';
import { BalancePanel } from './ui/BalancePanel.ts';
import { BetSelector } from './ui/BetSelector.ts';
import type { BetOptions } from './ui/BetSelector.ts';
import { Button } from './ui/Button.ts';
import { LoadingScreen } from './ui/LoadingScreen.ts';
import { Message } from './ui/Message.ts';
import { PayoutCoins } from './ui/PayoutCoins.ts';
import { QuotePanel } from './ui/QuotePanel.ts';
import { ResultPanel } from './ui/ResultPanel.ts';
import { RoundHistory } from './ui/RoundHistory.ts';
import { ToggleButton } from './ui/ToggleButton.ts';
import { soundIcon, turboIcon } from './ui/icons.ts';
import { SoundPlayer } from './audio/SoundPlayer.ts';
import type { SoundFiles } from './audio/SoundPlayer.ts';
import { isCalm } from './calm.ts';
import { Preferences } from './Preferences.ts';
import { RoundLog } from './RoundLog.ts';

/** When a wait is long enough to say something about it. */
const SLOW_AFTER_MS = 3_000;
const VERY_SLOW_AFTER_MS = 10_000;
const TOAST_MS = 3_500;

export type GameOptions<TRound extends Round> = {
  /** The server's name for the game: the last part of the socket's address. */
  id: string;
  clientVersion: string;
  isRound: RoundGuard<TRound>;
  bet: Omit<BetOptions, 'label'>;
  texts: GameTexts;
  /** The game's recorded sounds, the framework's own among them. They are downloaded once the game can be played. */
  sounds: SoundFiles;
  /** A picture of a coin. Copies of it carry each payout to the balance. */
  payoutCoin: string;
};

const find = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!;

/**
 * Everything a bet-and-watch game shares: connecting, betting, recovering, and telling the player
 * what is going on. A game extends it and writes only what is its own: its controls and its scene.
 *
 * `present` is the only door through which a result reaches the scene, and what goes through it is
 * always a round the server sent.
 */
export abstract class Game<TRound extends Round, TChoice extends Record<string, unknown>> {
  private readonly _texts: GameTexts;
  private readonly _soundFiles: SoundFiles;
  private readonly _lowestBet: number;
  private readonly _connection: ServerConnection<TRound>;
  private readonly _quotes: QuoteKeeper<TRound>;
  private readonly _flow: RoundFlow<TRound, TChoice>;
  private readonly _balancePanel: BalancePanel;
  private readonly _betSelector: BetSelector;
  private readonly _quotePanel: QuotePanel;
  private readonly _playButton: Button;
  private readonly _turboButton: ToggleButton;
  private readonly _soundButton: ToggleButton;
  private readonly _preferences = new Preferences();
  protected readonly sounds = new SoundPlayer(this._preferences.get('sound', true));
  private readonly _loading = new LoadingScreen(find('#loading'));
  private readonly _background = find('.background');
  private readonly _banner = new Message('banner');
  private readonly _toast = new Message('toast');
  private readonly _hint = new Message('hint');
  private readonly _result = new ResultPanel();
  private readonly _alert = new AlertDialog();
  private readonly _log: RoundLog<TRound>;
  private readonly _history: RoundHistory<TRound>;
  private readonly _payoutCoins: PayoutCoins;
  /** A payout shown on the stage whose new balance the server has not sent yet. */
  private _payoutOnItsWay = 0;
  private _slowTimers: number[] = [];
  /** The connection is often ready before the images are, and a bet needs something to show it. */
  private _sceneReady = false;
  private _hasPlayed = false;

  constructor({ id, clientVersion, isRound, bet, texts, sounds, payoutCoin }: GameOptions<TRound>) {
    this._texts = texts;
    this._soundFiles = sounds;
    this._payoutCoins = new PayoutCoins(payoutCoin);
    this._lowestBet = Math.min(...bet.steps);
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const session = new BrowserSessionStore(id, new URLSearchParams(location.search).get('userId'));
    this._connection = new ServerConnection<TRound>({
      url: `${scheme}://${location.host}/games/${id}`,
      clientVersion,
      session,
      isRound,
      openSocket,
    });
    this._log = new RoundLog({ key: `history:${id}:${session.userId}`, isRound });
    this._history = new RoundHistory({
      texts: { ...texts.history, bet: texts.bet, multiplier: texts.multiplier },
      name: (round) => this.nameResult(round),
    });
    this._quotes = new QuoteKeeper(this._connection, bet.initial);
    this._flow = new RoundFlow(this._connection, this._quotes);
    this._balancePanel = new BalancePanel(texts.balance);
    this._betSelector = new BetSelector({ ...bet, label: texts.bet });
    this._quotePanel = new QuotePanel({ multiplier: texts.multiplier, win: texts.potentialWin });
    this._playButton = new Button('main-button', texts.play);
    this._turboButton = new ToggleButton(texts.turbo, turboIcon, this._preferences.get('turbo', false));
    this._soundButton = new ToggleButton(texts.sound, soundIcon, this.sounds.isOn);
  }

  /** Controls that only this game has. They go above the bet. */
  protected abstract createControls(): HTMLElement[];
  /**
   * Loads what the scene needs and adds it to the stage, the space the layout leaves for it. How it
   * is drawn is up to the game: elements and CSS are enough for a coin, another one may bring a canvas.
   */
  protected abstract createScene(stage: HTMLElement): Promise<void>;
  protected abstract setControlsEnabled(enabled: boolean): void;
  /** What the player chose, in the fields place_round expects. */
  protected abstract currentChoice(): TChoice;
  /** The bet is on its way and there is no result yet. This has to look good for as long as it takes. */
  protected abstract launch(): void;
  /** The player wants to see this round's result now. It changes how long the animation takes, never how it ends. */
  protected abstract hurry(): void;
  /** Plays the animation that ends in this round's result. */
  protected abstract present(round: TRound): Promise<void>;
  /** What came out, in a word, such as "Heads". */
  protected abstract nameResult(round: TRound): string;
  /** The result has been seen. The framework says it and counts the payout; the rest is the game's. */
  protected abstract celebrate(round: TRound): void;
  /** There is no result to show. The scene goes back to rest without looking like one. */
  protected abstract cancelLaunch(): Promise<void>;

  async start(): Promise<void> {
    document.documentElement.classList.toggle('is-calm', isCalm);
    find('#top').append(this._balancePanel.root, this._history.root, this._turboButton.root, this._soundButton.root);
    this._history.show(this._log.entries);
    find('#controls').append(
      ...this.createControls(),
      this._betSelector.root,
      this._quotePanel.root,
      this._playButton.root,
    );
    find('#stage').append(this._hint.root, this._result.root, this._banner.root, this._toast.root);
    document.body.append(this._payoutCoins.root, this._history.panel, this._alert.root);
    this._refreshControls();

    const sceneReady = this._startScene();
    this._listen(sceneReady);
    this._connection.connect();
    try {
      await sceneReady;
    } catch (error) {
      // A picture that did not arrive, or a device that cannot draw the scene. Without it there is no game.
      console.error(error);
      this._tell('notLoaded', () => location.reload());
    }
  }

  /** Every round in a hurry. Only the scene reads it: the bet and its result are the same. */
  protected get turbo(): boolean {
    return this._turboButton.isOn;
  }

  /** Takes the picture behind the game this many pixels down, as if a camera had gone up, or up if negative. */
  protected lookUp(pixels: number): void {
    this._background.style.transform = `translateY(${pixels}px)`;
  }

  /** A short message over the stage. */
  private _say(text: string): void {
    this._toast.show(text, TOAST_MS);
  }

  private async _startScene(): Promise<void> {
    await this.createScene(find('#stage'));
    this._sceneReady = true;
    this._refreshControls();
  }

  private _listen(sceneReady: Promise<void>): void {
    this._playButton.on('press', () => {
      if (this._isBroke) this._connection.startOver();
      else void this._play();
    });
    this._turboButton.on('change', (on) => {
      this._preferences.set('turbo', on);
      this.sounds.play(on ? 'toggleOn' : 'toggleOff');
      if (on) this._hurry();
    });
    this._soundButton.on('change', (on) => {
      this._preferences.set('sound', on);
      this.sounds.isOn = on;
      // Turning it off is answered by the silence itself.
      if (on) this.sounds.play('toggleOn');
    });
    // Every other button clicks. The main one has the game's own sound, and the switches have theirs.
    document.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('button:not(.main-button, .toggle)')) this.sounds.play('click');
    });
    find('#stage').addEventListener('pointerdown', () => this._hurry());
    // The keyboard's way of tapping the stage. Space and Enter stay with the focused button, which may be Flip.
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') this._hurry(); });
    this._betSelector.on('change', (bet) => this._quotes.setBet(bet));
    this._quotes.on('change', () => this._refreshControls());
    this._flow.on('balance', (balance) => {
      this._showBalance(balance);
      this._refreshControls();
    });
    this._flow.on('state', (state) => this._onState(state));
    this._flow.on('openRound', (round) => {
      // A reload in the middle of a round: play it again from the start, with the result it already has.
      void sceneReady.then(() => {
        this._betSelector.bet = round.bet;
        this._quotePanel.setQuote(round);
        this._launch();
        this._say(this._texts.finishingLastRound);
        return this._show(round);
      });
    });
    this._connection.on('status', (status) => this._onStatus(status));
    this._connection.on('welcome', ({ sessionLost }) => { if (sessionLost) this._tell('sessionLost'); });

    // The moments when a phone's connection has probably died without saying so.
    window.addEventListener('online', () => this._connection.checkNow());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this._connection.checkNow(); });
  }

  /** Not even the lowest bet. With real money this is where a deposit would go; the mock server only has new sessions. */
  private get _isBroke(): boolean {
    return this._flow.balance < this._lowestBet;
  }

  private async _play(): Promise<void> {
    if (!this._sceneReady || !this._flow.canPlay) return;
    this._launch();
    const outcome = await this._flow.play(this.currentChoice());
    if (outcome.kind !== 'round') {
      await this.cancelLaunch();
      this._explain(outcome);
      return;
    }
    const { round, quotedMultiplier } = outcome;
    if (round.multiplier !== quotedMultiplier) {
      this._say(this._texts.multiplierApplied(round.multiplier, quotedMultiplier));
    }
    await this._show(round);
  }

  private _hurry(): void {
    const { state } = this._flow;
    if (state === 'requesting' || state === 'recovering' || state === 'presenting') this.hurry();
  }

  private _launch(): void {
    this._hasPlayed = true;
    this._payoutCoins.finish();
    this._result.hide();
    this.launch();
  }

  /**
   * A balance the server sent. After a win it arrives as coins flying from the payout, and the number
   * walks there from the balance before. Any other balance jumps in, as does a win nobody is looking at.
   */
  private _showBalance(balance: number): void {
    const payout = this._payoutOnItsWay;
    if (payout > 0 && balance > this._balancePanel.balance && this._result.isShown && this._payoutCoins.canFly) {
      this._payoutOnItsWay = 0;
      const coins = this._payoutCoins.countFor(payout, this.turbo);
      this._balancePanel.walkTo(balance, coins);
      this._payoutCoins.fly(this._result.amountElement, this._balancePanel.amountElement, coins, this.turbo, () => this._balancePanel.coinArrived());
    } else {
      this._balancePanel.setBalance(balance);
    }
  }

  private async _show(round: TRound): Promise<void> {
    await this.present(round);
    // Only once the coin has landed: before, the strip would tell the result while it is in the air.
    if (this._log.add(round)) this._history.show(this._log.entries);
    const name = this.nameResult(round);
    if (round.payout > 0) {
      const counting = this._result.showWin(`${name}! ${this._texts.won}`, round.payout, this.turbo) / 1000;
      this.sounds.play('count', { lasts: counting });
      this.sounds.play('countEnd', { delay: counting });
    } else {
      this._result.showLoss(name, this._texts.lost);
    }
    this.celebrate(round);
    // The new balance comes in the reply to this ack, and the coins wait for it.
    this._payoutOnItsWay = round.payout;
    try {
      // Only now: a round acknowledged earlier would be lost if the page reloaded before the player saw it.
      await this._flow.settle(round);
    } finally {
      this._payoutOnItsWay = 0;
    }
  }

  /** Why there is no result. Every text about money here is something the server confirmed. */
  private _explain(outcome: Exclude<PlayOutcome<TRound>, { kind: 'round' }>): void {
    const { alerts } = this._texts;
    if (outcome.kind === 'multiplier-changed') {
      const { title, text, accept, decline } = alerts.multiplierChanged(outcome.from, outcome.to);
      this._ask({ title, text, actions: [{ label: accept, onPress: () => void this._play() }, { label: decline }] });
    } else if (outcome.kind === 'not-placed') {
      if (outcome.reason === 'server') {
        const { title, text, retry, close } = alerts.notPlaced;
        this._ask({ title, text, actions: [{ label: retry, onPress: () => void this._play() }, { label: close }] });
      } else {
        this._tell(outcome.reason === 'balance' ? 'notEnoughBalance' : 'betNotAllowed');
      }
    }
    // A lost session and a tab that was replaced have an alert of their own, because they can also happen at rest.
  }

  private _ask(alert: Parameters<AlertDialog['show']>[0]): void {
    this.sounds.play('alert');
    this._alert.show(alert);
  }

  private _tell(alert: 'sessionLost' | 'notEnoughBalance' | 'betNotAllowed' | 'rejected' | 'notLoaded', onPress?: () => void): void {
    const { title, text, close } = this._texts.alerts[alert];
    this._ask({ title, text, actions: [{ label: close, ...(onPress ? { onPress } : {}) }] });
  }

  private _onStatus(status: ConnectionStatus): void {
    if (status === 'reconnecting') this._banner.show(this._texts.reconnecting);
    else this._banner.hide();
    this._loading.say(status === 'reconnecting' ? this._texts.connecting : '');
    if (status === 'replaced') {
      const { title, text, takeOver } = this._texts.alerts.replaced;
      this._ask({ title, text, actions: [{ label: takeOver, onPress: () => this._connection.takeOver() }] });
    }
    if (status === 'rejected') this._tell('rejected', () => location.reload());
    this._refreshControls();
  }

  private _onState(state: FlowState): void {
    if (state === 'requesting' && this._slowTimers.length === 0) {
      this._slowTimers = [
        window.setTimeout(() => this._toast.show(this._texts.slow), SLOW_AFTER_MS),
        window.setTimeout(() => this._toast.show(this._texts.verySlow), VERY_SLOW_AFTER_MS),
      ];
    } else if (state !== 'requesting' && state !== 'recovering' && this._slowTimers.length > 0) {
      this._slowTimers.forEach(clearTimeout);
      this._slowTimers = [];
      this._toast.hide();
    }
    this._refreshControls();
  }

  private _refreshControls(): void {
    const { state, balance, canPlay } = this._flow;
    const resting = state === 'idle' || state === 'settled';
    // The last one is the first quote, unless there is a round from before to finish first.
    const loaded = [this._sceneReady, state !== 'connecting', state !== 'connecting' && (this._quotes.current !== null || !resting)];
    this._loading.progress = loaded.filter(Boolean).length / loaded.length;
    // Only now, so that the sounds never share the network with what the first bet needs.
    if (loaded.every(Boolean)) void this.sounds.load(this._soundFiles);
    this._betSelector.max = balance;
    this._betSelector.enabled = resting;
    this.setControlsEnabled(resting);
    const affordable = this._betSelector.bet <= balance;
    const ready = this._sceneReady && canPlay && affordable;
    const canRefill = resting && this._isBroke && this._connection.status === 'ready';
    this._playButton.enabled = ready || canRefill;
    this._playButton.waiting = !resting;
    if (state === 'connecting' || (resting && affordable)) this._playButton.label = this._texts.play;
    else if (!resting) this._playButton.label = this._texts.playing;
    else this._playButton.label = this._isBroke ? this._texts.refill : this._texts.balanceTooLow;
    if (ready && !this._hasPlayed) this._hint.show(this._texts.hint);
    else this._hint.hide();
    // During a round the panel keeps the numbers the player bet with.
    if (resting) this._quotePanel.setQuote(this._quotes.current);
  }
}
