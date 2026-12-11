import { Game } from '../framework/Game.ts';
import { Confetti } from '../framework/ui/confetti.ts';
import { Pick } from '../framework/ui/Pick.ts';
import { PaperRain } from '../framework/ui/paperRain.ts';
import { vibrate } from '../framework/vibrate.ts';
import { Coin } from './Coin.ts';
import { isCoinRound } from './CoinRound.ts';
import type { CoinRound, Side } from './CoinRound.ts';
import { coinSounds } from './coinSounds.ts';
import { texts } from './texts.ts';
import headsImage from './art/coin-heads.webp';
import reliefImage from './art/coin-relief.webp';
import tailsImage from './art/coin-tails.webp';

/** How loud each layer of the crowd is, from 0 to 1. The crowd is low, so that it covers nothing. */
const CROWD_VOLUME = 0.2;
/** About 6 dB over the crowd: the ground holds its breath, it does not shout. */
const TENSION_VOLUME = 0.3;
const CHANT_VOLUME = 0.5;
/** A little under full, so that the coins of the payout are heard through the shout. */
const GOAL_VOLUME = 0.7;
/** Under the goal: a loss happens half of the time, and must not sound bigger than a win. */
const MISS_VOLUME = 0.5;
/** Wins in a row before the stands start to sing. */
const WINS_TO_SING = 3;
/** In turbo the next throw comes soon: the goal is cut short instead of being buried by it. */
const TURBO_GOAL_SECONDS = 1.6;

export class CoinFlipGame extends Game<CoinRound, { pick: Side }> {
  private readonly _sidePicker = new Pick<Side>({
    choices: [
      { value: 'heads', label: texts.heads, image: headsImage },
      { value: 'tails', label: texts.tails, image: tailsImage },
    ],
    value: 'heads',
    label: texts.side,
  });
  private readonly _coin = new Coin(reliefImage);
  private readonly _confetti = new Confetti();
  /** Every win of a streak, as the stands sing. */
  private readonly _paperRain = new PaperRain();
  /** The crowd's layers. During a streak the chant takes the crowd's place, and gives it back on a loss. */
  private readonly _crowd = this.sounds.loop('crowd');
  private readonly _tension = this.sounds.loop('tension');
  private readonly _chant = this.sounds.loop('chant');
  private _winsInARow = 0;

  constructor() {
    super({
      id: 'coinflip',
      clientVersion: '0.1.0',
      isRound: isCoinRound,
      texts,
      sounds: coinSounds,
      payoutCoin: headsImage,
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
    return { pick: this._sidePicker.value };
  }

  protected async createScene(stage: HTMLElement): Promise<void> {
    await this._coin.load();
    stage.prepend(this._coin.root);
    this._coin.start();
    this._coin.on('camera', (pixels) => this.lookUp(pixels));
    this._coin.on('hit', (strength) => {
      this.sounds.play('land', { gain: strength });
      vibrate(strength);
    });
    stage.append(this._confetti.root);
    document.body.append(this._paperRain.root);
    // It plays as soon as its file is here and the player has touched the page.
    this._crowd.fadeTo(CROWD_VOLUME, 2);
  }

  protected launch(): void {
    this._sidePicker.outcome = null;
    this._coin.spin(this.turbo);
    this.sounds.cut('goal', 0.4);
    this.sounds.cut('miss', 0.4);
    this.sounds.play('flick');
    // A turbo flight is too short to hold a breath.
    if (!this.turbo) this._tension.fadeTo(TENSION_VOLUME, 1.2);
  }

  protected hurry(): void {
    this._coin.hurry();
  }

  protected present(round: CoinRound): Promise<void> {
    // After a reload the picker is back at its first side. The round knows which one was played.
    this._sidePicker.value = round.pick;
    return this._coin.landOn(round.result);
  }

  protected nameResult(round: CoinRound): string {
    return texts[round.result];
  }

  protected celebrate(round: CoinRound): void {
    const won = round.payout > 0;
    this._coin.react(won);
    // The result comes in at once and the held breath fades out under it, so there is no gap between them.
    this._tension.fadeTo(0, 0.8);
    if (won) {
      this.sounds.play('goal', { gain: GOAL_VOLUME, ...(this.turbo ? { lasts: TURBO_GOAL_SECONDS } : {}) });
      this._winsInARow += 1;
      if (this._winsInARow === WINS_TO_SING) {
        // One crossfade: the singing grows while the crowd goes, so the ground is never quiet.
        this._chant.fadeTo(CHANT_VOLUME, 3);
        this._crowd.fadeTo(0, 3);
      }
    } else {
      this.sounds.play('miss', { gain: MISS_VOLUME });
      if (this._winsInARow >= WINS_TO_SING) {
        this._chant.fadeTo(0, 2.5);
        this._crowd.fadeTo(CROWD_VOLUME, 2.5);
      }
      this._winsInARow = 0;
    }
    this._sidePicker.outcome = won ? 'won' : 'lost';
    if (won) this._confetti.throw();
    if (won && this._winsInARow >= WINS_TO_SING) this._paperRain.fall();
  }

  protected cancelLaunch(): Promise<void> {
    this._tension.fadeTo(0, 0.8);
    return this._coin.cancelSpin();
  }
}
