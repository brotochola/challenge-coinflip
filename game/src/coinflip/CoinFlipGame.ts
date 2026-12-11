import { Game } from '../framework/Game.ts';
import { Confetti } from '../framework/ui/confetti.ts';
import { vibrate } from '../framework/vibrate.ts';
import { Coin } from './Coin.ts';
import { isCoinRound } from './CoinRound.ts';
import type { CoinRound, Side } from './CoinRound.ts';
import { SidePicker } from './SidePicker.ts';
import { flick, land, lose, win } from './coinSounds.ts';
import { texts } from './texts.ts';
import headsImage from './art/coin-heads.webp';
import reliefImage from './art/coin-relief.webp';
import tailsImage from './art/coin-tails.webp';

export class CoinFlipGame extends Game<CoinRound, { pick: Side }> {
  private readonly _sidePicker = new SidePicker({
    heads: { label: texts.heads, image: headsImage },
    tails: { label: texts.tails, image: tailsImage },
  }, 'heads');
  private readonly _coin = new Coin(reliefImage);
  private readonly _confetti = new Confetti();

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
    this._coin.on('camera', (pixels) => this.lookUp(pixels));
    for (const sound of [flick, land, win, lose]) this.sounds.prepare(sound);
    this._coin.on('hit', (strength) => {
      this.sounds.play(land, strength);
      vibrate(strength);
    });
    stage.append(this._confetti.root);
  }

  protected launch(): void {
    this._sidePicker.outcome = null;
    this._coin.spin(this.turbo);
    this.sounds.play(flick);
  }

  protected hurry(): void {
    this._coin.hurry();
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
    this.sounds.play(won ? win : lose);
    this._sidePicker.outcome = won ? 'won' : 'lost';
    if (won) this._confetti.throw();
  }

  protected cancelLaunch(): Promise<void> {
    return this._coin.cancelSpin();
  }
}
