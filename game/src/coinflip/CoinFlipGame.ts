import { Game } from '../framework/Game.ts';
import { formatMoney } from '../framework/ui/format.ts';
import { Coin } from './Coin.ts';
import { isCoinRound } from './CoinRound.ts';
import type { CoinRound, Side } from './CoinRound.ts';
import { SidePicker } from './SidePicker.ts';
import { texts } from './texts.ts';
import headsImage from './art/coin-heads.webp';
import tailsImage from './art/coin-tails.webp';

export class CoinFlipGame extends Game<CoinRound, { pick: Side }> {
  private readonly _sidePicker = new SidePicker({
    heads: { label: texts.heads, image: headsImage },
    tails: { label: texts.tails, image: tailsImage },
  }, 'heads');
  private readonly _coin = new Coin({ heads: headsImage, tails: tailsImage });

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
  }

  protected launch(): void {
    this._coin.spin();
  }

  protected present(round: CoinRound): Promise<void> {
    return this._coin.landOn(round.result);
  }

  protected celebrate({ result, payout }: CoinRound): void {
    this.say(payout > 0 ? texts.won(texts[result], formatMoney(payout)) : texts.lost(texts[result]));
  }

  protected cancelLaunch(): Promise<void> {
    return this._coin.cancelSpin();
  }
}
