import { Game } from '../framework/Game.ts';
import { throwConfetti } from '../framework/ui/confetti.ts';
import { Coin } from './Coin.ts';
import { isCoinRound } from './CoinRound.ts';
import type { CoinRound, Side } from './CoinRound.ts';
import { SidePicker } from './SidePicker.ts';
import { texts } from './texts.ts';
import headsImage from './art/coin-heads.webp';
import headsNormal from './art/heads-normal.webp';
import headsTint from './art/heads-tint.webp';
import tailsImage from './art/coin-tails.webp';
import tailsNormal from './art/tails-normal.webp';
import tailsTint from './art/tails-tint.webp';

export class CoinFlipGame extends Game<CoinRound, { pick: Side }> {
  private readonly _sidePicker = new SidePicker({
    heads: { label: texts.heads, image: headsImage },
    tails: { label: texts.tails, image: tailsImage },
  }, 'heads');
  private readonly _coin = new Coin({
    heads: { normal: headsNormal, tint: headsTint },
    tails: { normal: tailsNormal, tint: tailsTint },
  });
  private _stage!: HTMLElement;

  constructor() {
    super({
      id: 'coinflip',
      clientVersion: '0.1.0',
      isRound: isCoinRound,
      texts,
      // Amounts, not multipliers: those always come from the server.
      bet: { steps: [1, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000], shortcuts: [10, 50, 100, 500], initial: 10 },
    });
  }

  protected createControls(): HTMLElement[] {
    return [this._sidePicker.root];
  }

  protected setControlsEnabled(enabled: boolean): void {
    this._sidePicker.enabled = enabled;
  }

  protected currentChoice(): { pick: Side } {
    return { pick: this._sidePicker.side };
  }

  protected async createScene(stage: HTMLElement): Promise<void> {
    await this._coin.load();
    stage.prepend(this._coin.root);
    this._coin.start();
    this._stage = stage;
  }

  protected launch(): void {
    this._sidePicker.outcome = null;
    this._coin.spin();
  }

  protected present(round: CoinRound): Promise<void> {
    // After a reload the picker is back at its first side. The round knows which one was played.
    this._sidePicker.side = round.pick;
    return this._coin.landOn(round.result);
  }

  protected nameResult(round: CoinRound): string {
    return texts[round.result];
  }

  protected celebrate(round: CoinRound): void {
    const won = round.payout > 0;
    this._coin.react(won);
    this._sidePicker.outcome = won ? 'won' : 'lost';
    if (won) throwConfetti(this._stage);
  }

  protected cancelLaunch(): Promise<void> {
    return this._coin.cancelSpin();
  }
}
